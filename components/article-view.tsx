"use client";

import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, CopyIcon, DownloadIcon, ExternalLinkIcon, GlobeIcon, InfoIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  buildExportDocument,
  downloadFileName,
  withPrompt,
  type ExportSource,
} from "@/lib/export-document";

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

export type ArticleViewProps = {
  article: ExportSource;
  prompt: string;
  onPromptChange: (value: string) => void;
  customPrompt: string;
  onCustomPromptChange: (value: string) => void;
  openNote: string | null;
  onOpenNote: (note: string | null) => void;
  /** Shown under the "저장" panel title. */
  saveDescription?: React.ReactNode;
  /** Actions placed above 복사하기 in the "저장" panel. */
  saveLead?: React.ReactNode;
  /** Actions placed below .md 다운로드 in the "저장" panel. */
  saveTrail?: React.ReactNode;
};

/** Article card with the 저장 and LLM으로 보내기 panels, shared by conversion and saved articles. */
export function ArticleView({
  article,
  prompt,
  onPromptChange,
  customPrompt,
  onCustomPromptChange,
  openNote,
  onOpenNote,
  saveDescription,
  saveLead,
  saveTrail,
}: ArticleViewProps) {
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
            {saveDescription && <CardDescription>{saveDescription}</CardDescription>}
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {saveLead}
            <Button variant="outline" onClick={copy}>
              <CopyIcon data-icon="inline-start" />
              복사하기
            </Button>
            <Button variant="outline" onClick={download}>
              <DownloadIcon data-icon="inline-start" />
              .md 다운로드
            </Button>
            {saveTrail}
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
