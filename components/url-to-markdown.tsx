"use client";

import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckIcon,
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GlobeIcon,
  InfoIcon,
  LinkIcon,
  XIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  buildExportDocument,
  downloadFileName,
  withPrompt,
} from "@/lib/export-document";

type Article = { title: string; author: string; url: string; markdown: string };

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

const PROMPTS = [
  { value: "none", label: "없음" },
  { value: "요약해줘", label: "요약해줘" },
  { value: "한국어로 번역해줘", label: "한국어로 번역해줘" },
  { value: "쉽게 설명해줘", label: "쉽게 설명해줘" },
  { value: "custom", label: "직접 입력" },
] as const;

const DESTINATIONS = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/new" },
] as const;

const markdownComponents: Components = {
  // The page title is the only h1; body headings start one level lower.
  h1: ({ id, children }) => <h2 id={id}>{children}</h2>,
  a: ({ href, title, children }) => (
    <a href={href} title={title} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

export function UrlToMarkdown() {
  const [url, setUrl] = React.useState("");
  const [view, setView] = React.useState<ViewState>({ status: "idle" });
  const [prompt, setPrompt] = React.useState<string>("none");
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [openNote, setOpenNote] = React.useState<string | null>(null);
  const requestId = React.useRef(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const loading = view.status === "loading";
  const canConvert = url.trim() !== "" && !loading;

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
        ? { status: "done", article: data }
        : { status: "error", code: data.code in ERRORS ? data.code : "fetch_failed" };
    } catch {
      next = { status: "error", code: "fetch_failed" };
    }
    // A clear or a newer conversion makes this response stale.
    if (id !== requestId.current) return;
    if (next.status === "done") setUrl(next.article.url);
    setView(next);
  }

  function clear() {
    requestId.current++;
    setUrl("");
    setCustomPrompt("");
    setOpenNote(null);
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
        <Result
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
        />
      )}
    </div>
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

type ResultProps = {
  article: Article;
  prompt: string;
  onPromptChange: (value: string) => void;
  customPrompt: string;
  onCustomPromptChange: (value: string) => void;
  openNote: string | null;
  onOpenNote: (note: string | null) => void;
};

function Result({
  article,
  prompt,
  onPromptChange,
  customPrompt,
  onCustomPromptChange,
  openNote,
  onOpenNote,
}: ResultProps) {
  const exportDocument = buildExportDocument(article);
  const site = new URL(article.url).hostname;

  function copy() {
    navigator.clipboard.writeText(exportDocument).then(
      () => toast.add({ title: "Markdown을 복사했습니다", type: "success" }),
      () => toast.add({ title: "복사하지 못했습니다", type: "error" })
    );
  }

  function download() {
    const href = URL.createObjectURL(
      new Blob([exportDocument], { type: "text/markdown;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = href;
    link.download = downloadFileName(article.title, article.url);
    link.click();
    URL.revokeObjectURL(href);
  }

  function openIn(destination: (typeof DESTINATIONS)[number]) {
    const promptText =
      prompt === "custom" ? customPrompt : prompt === "none" ? "" : prompt;
    // Both must start inside the click so the browser allows them.
    const copied = navigator.clipboard.writeText(withPrompt(promptText, exportDocument));
    window.open(destination.url, "_blank", "noopener,noreferrer");
    copied.then(
      () =>
        onOpenNote(
          `복사했습니다. 새 탭의 ${destination.name} 대화창에 붙여넣기만 하세요.`
        ),
      () =>
        onOpenNote("클립보드에 복사하지 못했습니다. 복사하기 버튼으로 다시 시도해 주세요.")
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <Card className="order-2 lg:order-1">
        <CardHeader className="border-b">
          <CardDescription className="flex items-center gap-1.5 break-all">
            <GlobeIcon className="size-3.5 shrink-0" />
            {site}
          </CardDescription>
          <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight break-words">
            {article.title || site}
          </h1>
          {article.author && (
            <p className="text-muted-foreground">
              저자 <span>{article.author}</span>
            </p>
          )}
        </CardHeader>
        <CardContent>
          <article className="markdown">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {article.markdown}
            </ReactMarkdown>
          </article>
        </CardContent>
      </Card>

      <aside
        aria-label="내보내기"
        className="order-1 grid gap-4 sm:grid-cols-2 lg:sticky lg:top-6 lg:order-2 lg:grid-cols-1"
      >
        <Card size="sm">
          <CardHeader>
            <CardTitle>저장</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button variant="outline" onClick={copy}>
              <CopyIcon data-icon="inline-start" />
              복사하기
            </Button>
            <Button variant="outline" onClick={download}>
              <DownloadIcon data-icon="inline-start" />
              .md 다운로드
            </Button>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>LLM으로 보내기</CardTitle>
            <CardDescription className="break-keep">프롬프트를 고르면 본문 앞에 붙여서 넘깁니다.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ToggleGroup
              aria-label="프롬프트"
              variant="outline"
              size="sm"
              className="w-full flex-wrap"
              value={[prompt]}
              onValueChange={(value) => {
                // Pressing the selected chip again must not leave nothing selected.
                if (value.length > 0) onPromptChange(value[0]);
              }}
            >
              {PROMPTS.map((item) => (
                <ToggleGroupItem
                  key={item.value}
                  value={item.value}
                  className="aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {prompt === "custom" && (
              <>
                <Textarea
                  aria-label="직접 입력한 프롬프트"
                  placeholder="예: 핵심만 세 줄로 정리하고, 반론도 하나 들어줘"
                  value={customPrompt}
                  onChange={(event) => onCustomPromptChange(event.target.value)}
                />
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <InfoIcon className="size-3.5 shrink-0" />
                  이 문장은 저장되지 않습니다.
                </p>
              </>
            )}
            {DESTINATIONS.map((destination) => (
              <Button key={destination.name} onClick={() => openIn(destination)}>
                {destination.name}로 열기
                <ExternalLinkIcon data-icon="inline-end" />
              </Button>
            ))}
            {openNote && (
              <p role="status" className="flex items-start gap-1.5 text-xs">
                <CheckIcon className="mt-0.5 size-3.5 shrink-0" />
                {openNote}
              </p>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
