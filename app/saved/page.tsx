import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SavedArticleList } from "@/components/saved-article-list";
import { listSavedArticles } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "저장한 글 · URL → Markdown" };

export default async function SavedPage() {
  const supabase = await createClient();
  // Authorize from the server-verified identity, not from client state.
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/auth/login?next=/saved");

  const articles = await listSavedArticles(supabase);

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">저장한 글</h1>
        {articles.length > 0 && (
          <p className="text-sm text-muted-foreground">{articles.length}개 · 최근에 저장한 순</p>
        )}
      </div>
      <SavedArticleList articles={articles} />
    </main>
  );
}
