import type { SupabaseClient } from "@supabase/supabase-js";

import type { ExportSource } from "@/lib/export-document";

export type SavedArticle = ExportSource & { id: string; saved_at: string };

const TABLE = "saved_articles";

/** Where login and sign-up send the user back to finish a save they started signed out. */
export const RESUME_SAVE_PATH = "/?save=pending";
export const LOGIN_TO_SAVE_PATH = `/auth/login?next=${encodeURIComponent(RESUME_SAVE_PATH)}`;

const PENDING_KEY = "saved-articles:pending";

// Dates read the same on the server and in the browser, in the users' time zone.
const TIME_ZONE = "Asia/Seoul";

/** "2026. 12. 16." for list rows. */
export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ko-KR", { timeZone: TIME_ZONE });
}

/** "2026년 12월 16일" for notes and the article view. */
export function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function siteOf(url: string): string {
  return new URL(url).hostname;
}

/** Keep the converted article across the login round trip. */
export function stashPendingSave(article: ExportSource) {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(article));
}

export function peekPendingSave(): ExportSource | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null");
    return value && typeof value.url === "string" && typeof value.markdown === "string"
      ? {
          title: String(value.title ?? ""),
          author: String(value.author ?? ""),
          url: value.url,
          markdown: value.markdown,
        }
      : null;
  } catch {
    return null;
  }
}

export function takePendingSave(): ExportSource | null {
  const article = peekPendingSave();
  sessionStorage.removeItem(PENDING_KEY);
  return article;
}

/** Saves the article for the signed-in user; the same URL replaces the old copy. */
export async function saveArticle(client: SupabaseClient, article: ExportSource) {
  const { data, error } = await client
    .from(TABLE)
    .upsert(
      {
        url: article.url,
        title: article.title,
        author: article.author,
        markdown: article.markdown,
      },
      { onConflict: "user_id,url" }
    )
    .select("id, saved_at")
    .single();
  if (error) throw error;
  return data as { id: string; saved_at: string };
}

/** The saved date of this URL for the signed-in user, or null when not saved. */
export async function findSavedAt(client: SupabaseClient, url: string) {
  const { data, error } = await client
    .from(TABLE)
    .select("saved_at")
    .eq("url", url)
    .maybeSingle();
  if (error) throw error;
  return (data?.saved_at as string | undefined) ?? null;
}

export async function deleteSavedArticle(client: SupabaseClient, id: string) {
  const { error } = await client.from(TABLE).delete().eq("id", id);
  if (error) throw error;
}

export async function listSavedArticles(client: SupabaseClient) {
  const { data, error } = await client
    .from(TABLE)
    .select("id, url, title, author, saved_at")
    .order("saved_at", { ascending: false });
  if (error) throw error;
  return data as Omit<SavedArticle, "markdown">[];
}

export async function getSavedArticle(client: SupabaseClient, id: string) {
  // A malformed id is just an article that does not exist.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await client
    .from(TABLE)
    .select("id, url, title, author, markdown, saved_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as SavedArticle | null;
}
