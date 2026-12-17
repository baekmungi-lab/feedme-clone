"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookmarkIcon,
  CheckIcon,
  CircleAlertIcon,
  LinkIcon,
  RotateCwIcon,
  XIcon,
} from "lucide-react";

import { ArticleView } from "@/components/article-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { ExportSource } from "@/lib/export-document";
import {
  findSavedAt,
  formatLongDate,
  LOGIN_TO_SAVE_PATH,
  saveArticle,
  stashPendingSave,
  takePendingSave,
} from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/client";

type Article = ExportSource;

type SaveState =
  | { status: "checking" }
  | { status: "unsaved" }
  | { status: "saving" }
  // justSaved: saved in this visit; otherwise an earlier save of the same URL.
  | { status: "saved"; savedAt: string; justSaved: boolean };

type ErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "fetch_failed"
  | "not_html"
  | "too_large"
  | "no_content";

type ViewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; code: ErrorCode }
  | { status: "done"; article: Article };

const ERRORS: Record<ErrorCode, { title: string; description: string }> = {
  invalid_url: {
    title: "올바른 URL이 아닙니다",
    description: "https://로 시작하는 웹 페이지 주소를 입력해 주세요.",
  },
  blocked_address: {
    title: "이 주소는 가져올 수 없습니다",
    description: "내부 네트워크 주소는 변환하지 않습니다.",
  },
  fetch_failed: {
    title: "페이지에 연결하지 못했습니다",
    description: "응답이 없거나 시간이 너무 오래 걸렸습니다. 잠시 뒤 다시 시도해 주세요.",
  },
  not_html: {
    title: "웹 페이지가 아닙니다",
    description: "HTML 문서만 변환할 수 있습니다. 파일 주소가 아닌 글 주소를 넣어 주세요.",
  },
  too_large: {
    title: "페이지가 너무 큽니다",
    description: "5MB가 넘는 페이지는 변환하지 않습니다.",
  },
  no_content: {
    title: "본문을 찾지 못했습니다",
    description:
      "로그인이 필요하거나, 자바스크립트로만 그려지는 페이지일 수 있습니다. 다른 주소로 다시 시도해 주세요.",
  },
};

type Props = { signedIn: boolean };

export function UrlToMarkdown({ signedIn }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [url, setUrl] = React.useState("");
  const [view, setView] = React.useState<ViewState>({ status: "idle" });
  const [save, setSave] = React.useState<SaveState>({ status: "unsaved" });
  const [prompt, setPrompt] = React.useState<string>("none");
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [openNote, setOpenNote] = React.useState<string | null>(null);
  const requestId = React.useRef(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const loading = view.status === "loading";
  const canConvert = url.trim() !== "" && !loading;

  async function runSave(article: Article, title: string, before: SaveState) {
    const id = requestId.current;
    setSave({ status: "saving" });
    try {
      const saved = await saveArticle(createClient(), article);
      if (id !== requestId.current) return;
      setSave({ status: "saved", savedAt: saved.saved_at, justSaved: true });
      toast.add({
        title,
        type: "success",
        actionProps: { children: "저장한 글 보기", onClick: () => router.push("/saved") },
      });
    } catch {
      if (id !== requestId.current) return;
      setSave(before);
      toast.add({
        title: "저장하지 못했습니다",
        description: "잠시 뒤 다시 시도해 주세요.",
        type: "error",
      });
    }
  }

  // Coming back from login or sign-up with a save started while signed out.
  React.useEffect(() => {
    if (searchParams.get("save") !== "pending") return;
    const pending = takePendingSave();
    router.replace("/");
    if (!pending) return;
    const id = ++requestId.current;
    void Promise.resolve().then(() => {
      if (id !== requestId.current) return;
      setUrl(pending.url);
      setView({ status: "done", article: pending });
      if (signedIn) runSave(pending, "로그인하고 이 글을 저장했습니다", { status: "unsaved" });
    });
    // Runs once for the URL it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function convert(event: React.FormEvent) {
    event.preventDefault();
    if (!canConvert) return;
    const id = ++requestId.current;
    setOpenNote(null);
    setView({ status: "loading" });

    let next: ViewState;
    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      next = data.ok
        ? {
            status: "done",
            article: { title: data.title, author: data.author, url: data.url, markdown: data.markdown },
          }
        : { status: "error", code: data.code in ERRORS ? data.code : "fetch_failed" };
    } catch {
      next = { status: "error", code: "fetch_failed" };
    }
    // A clear or a newer conversion makes this response stale.
    if (id !== requestId.current) return;
    setView(next);
    if (next.status !== "done") return;
    if (!signedIn) {
      setSave({ status: "unsaved" });
      return;
    }

    setSave({ status: "checking" });
    let savedAt: string | null = null;
    try {
      savedAt = await findSavedAt(createClient(), next.article.url);
    } catch {
      // Unknown means the user can still save; the upsert keeps one copy.
    }
    if (id !== requestId.current) return;
    setSave(savedAt ? { status: "saved", savedAt, justSaved: false } : { status: "unsaved" });
  }

  function startSave(article: Article) {
    if (!signedIn) {
      stashPendingSave(article);
      router.push(LOGIN_TO_SAVE_PATH);
      return;
    }
    runSave(article, "저장했습니다", save);
  }

  function clear() {
    requestId.current++;
    setUrl("");
    setCustomPrompt("");
    setOpenNote(null);
    setSave({ status: "unsaved" });
    setView({ status: "idle" });
    inputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={convert} className="flex gap-2">
        <InputGroup className="h-10">
          <InputGroupAddon>
            <LinkIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={inputRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            aria-label="웹 페이지 URL"
            placeholder="변환할 웹 페이지 주소를 붙여넣으세요"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          {(url || view.status !== "idle") && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="지우기" onClick={clear}>
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        <Button type="submit" size="lg" disabled={!canConvert}>
          {loading ? (
            <>
              <Spinner data-icon="inline-start" aria-hidden role={undefined} />
              변환 중…
            </>
          ) : (
            "변환"
          )}
        </Button>
      </form>

      {view.status === "idle" && (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LinkIcon />
            </EmptyMedia>
            <EmptyTitle>웹 페이지를 Markdown으로</EmptyTitle>
            <EmptyDescription className="break-keep">
              글 주소를 붙여넣고 변환하면 본문만 깔끔하게 뽑아 드립니다. 복사하거나
              ChatGPT·Claude로 바로 넘길 수 있어요.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {view.status === "loading" && <LoadingResult />}

      {view.status === "error" && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{ERRORS[view.code].title}</AlertTitle>
          <AlertDescription>{ERRORS[view.code].description}</AlertDescription>
        </Alert>
      )}

      {view.status === "done" && (
        <ArticleView
          article={view.article}
          prompt={prompt}
          onPromptChange={(value) => {
            setPrompt(value);
            setOpenNote(null);
          }}
          customPrompt={customPrompt}
          onCustomPromptChange={setCustomPrompt}
          openNote={openNote}
          onOpenNote={setOpenNote}
          saveLead={
            <SaveAction
              signedIn={signedIn}
              state={save}
              onSave={() => startSave(view.article)}
            />
          }
        />
      )}
    </div>
  );
}

function SaveAction({
  signedIn,
  state,
  onSave,
}: {
  signedIn: boolean;
  state: SaveState;
  onSave: () => void;
}) {
  if (signedIn && state.status === "saving") {
    return (
      <Button disabled>
        <Spinner data-icon="inline-start" aria-hidden role={undefined} />
        저장 중…
      </Button>
    );
  }
  if (signedIn && state.status === "saved" && state.justSaved) {
    return (
      <>
        <Button variant="outline" disabled>
          <CheckIcon data-icon="inline-start" />
          저장됨
        </Button>
        <p className="text-xs text-muted-foreground">
          <Link href="/saved" className="underline underline-offset-4">
            저장한 글
          </Link>
          에서 다시 볼 수 있어요.
        </p>
      </>
    );
  }
  if (signedIn && state.status === "saved") {
    return (
      <>
        <Button variant="outline" onClick={onSave}>
          <RotateCwIcon data-icon="inline-start" />
          다시 저장
        </Button>
        <p className="text-xs break-keep text-muted-foreground">
          {formatLongDate(state.savedAt)}에 저장한 글입니다. 다시 저장하면 지금 내용으로
          바뀝니다.
        </p>
      </>
    );
  }
  return (
    <Button onClick={onSave} disabled={signedIn && state.status === "checking"}>
      <BookmarkIcon data-icon="inline-start" />
      저장
    </Button>
  );
}

function LoadingResult() {
  return (
    <Card role="status" aria-label="변환 중">
      <CardHeader className="gap-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="h-3 w-20" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
      </CardContent>
    </Card>
  );
}

