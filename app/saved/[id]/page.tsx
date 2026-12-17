import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeftIcon, FileQuestionIcon } from "lucide-react";

import { SavedArticleView } from "@/components/saved-article-view";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getSavedArticle } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "저장한 글 · URL → Markdown" };

export default async function SavedArticlePage({ params }: PageProps<"/saved/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect(`/auth/login?next=/saved/${encodeURIComponent(id)}`);

  // Row-level security returns nothing for another user's article.
  const article = await getSavedArticle(supabase, id);

  return (
    <main className="flex flex-col gap-4">
      <Link
        href="/saved"
        className={buttonVariants({
          variant: "link",
          size: "sm",
          className: "self-start px-0 text-muted-foreground",
        })}
      >
        <ChevronLeftIcon data-icon="inline-start" />
        저장한 글
      </Link>
      {article ? (
        <SavedArticleView article={article} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileQuestionIcon />
            </EmptyMedia>
            <EmptyTitle>글을 찾을 수 없습니다</EmptyTitle>
            <EmptyDescription className="break-keep">
              삭제했거나 다른 계정에서 저장한 글입니다.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/saved" className={buttonVariants({ variant: "outline" })}>
              저장한 글로 돌아가기
            </Link>
          </EmptyContent>
        </Empty>
      )}
    </main>
  );
}
