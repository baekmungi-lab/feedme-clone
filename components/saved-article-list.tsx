"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookmarkIcon, Trash2Icon } from "lucide-react";

import { DeleteSavedArticle } from "@/components/delete-saved-article";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatShortDate, siteOf, type SavedArticle } from "@/lib/saved-articles";

type Item = Omit<SavedArticle, "markdown">;

export function SavedArticleList({ articles }: { articles: Item[] }) {
  const router = useRouter();
  // Hide a deleted row at once; the refresh brings the count up to date.
  const [removed, setRemoved] = React.useState<string[]>([]);
  const visible = articles.filter((article) => !removed.includes(article.id));

  if (visible.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookmarkIcon />
          </EmptyMedia>
          <EmptyTitle>아직 저장한 글이 없습니다</EmptyTitle>
          <EmptyDescription className="break-keep">
            글을 변환한 뒤 저장하면 여기에서 다시 볼 수 있어요.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/" className={buttonVariants()}>
            글 변환하러 가기
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <Card className="gap-0 py-0">
      <ul className="divide-y">
        {visible.map((article) => {
          const site = siteOf(article.url);
          const title = article.title || site;
          return (
            <li key={article.id} className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link
                  href={`/saved/${article.id}`}
                  className="line-clamp-2 font-medium break-words hover:underline hover:underline-offset-4"
                >
                  {title}
                </Link>
                <p className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground [&>span:not(:last-child)]:after:ms-2.5 [&>span:not(:last-child)]:after:opacity-50 [&>span:not(:last-child)]:after:content-['·']">
                  <span className="break-all">{site}</span>
                  {article.author && <span>{article.author}</span>}
                  <span>{formatShortDate(article.saved_at)} 저장</span>
                </p>
              </div>
              <DeleteSavedArticle
                id={article.id}
                title={title}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`“${title}” 삭제`}
                    className="text-destructive hover:text-destructive"
                  />
                }
                onDeleted={() => {
                  setRemoved((ids) => [...ids, article.id]);
                  router.refresh();
                }}
              >
                <Trash2Icon />
              </DeleteSavedArticle>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
