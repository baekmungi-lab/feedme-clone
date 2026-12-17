"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLinkIcon, Trash2Icon } from "lucide-react";

import { ArticleView } from "@/components/article-view";
import { DeleteSavedArticle } from "@/components/delete-saved-article";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatLongDate, siteOf, type SavedArticle } from "@/lib/saved-articles";

export function SavedArticleView({ article }: { article: SavedArticle }) {
  const router = useRouter();
  const [prompt, setPrompt] = React.useState<string>("none");
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [openNote, setOpenNote] = React.useState<string | null>(null);

  return (
    <ArticleView
      article={article}
      prompt={prompt}
      onPromptChange={(value) => {
        setPrompt(value);
        setOpenNote(null);
      }}
      customPrompt={customPrompt}
      onCustomPromptChange={setCustomPrompt}
      openNote={openNote}
      onOpenNote={setOpenNote}
      saveDescription={`${formatLongDate(article.saved_at)} 저장`}
      saveTrail={
        <>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            원문 열기
            <ExternalLinkIcon data-icon="inline-end" />
          </a>
          <DeleteSavedArticle
            id={article.id}
            title={article.title || siteOf(article.url)}
            trigger={<Button variant="ghost" className="text-destructive hover:text-destructive" />}
            onDeleted={() => router.push("/saved")}
          >
            <Trash2Icon data-icon="inline-start" />
            삭제
          </DeleteSavedArticle>
        </>
      }
    />
  );
}
