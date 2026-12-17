"use client";

import * as React from "react";
import { BookmarkIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { peekPendingSave, RESUME_SAVE_PATH, siteOf } from "@/lib/saved-articles";

const subscribe = () => () => {};

// The auth pages are prerendered, so `next` is read in the browser only.
const readNext = () => new URLSearchParams(window.location.search).get("next");
const useNextParam = () => React.useSyncExternalStore(subscribe, readNext, () => null);

function pendingTitle() {
  const article = peekPendingSave();
  return article ? article.title || siteOf(article.url) : null;
}

/** Tells the user which article login or sign-up will save for them. */
export function PendingSaveNotice({ lead = "로그인하면" }: { lead?: string }) {
  const resuming = useNextParam() === RESUME_SAVE_PATH;
  // sessionStorage exists only in the browser, so the server renders nothing.
  const title = React.useSyncExternalStore(subscribe, pendingTitle, () => null);
  if (!resuming || !title) return null;

  return (
    <Alert className="mb-6">
      <BookmarkIcon />
      <AlertDescription className="break-keep">
        {lead} <b className="font-medium text-foreground">“{title}”</b> 글을 바로 저장합니다.
      </AlertDescription>
    </Alert>
  );
}

/** Keeps `?next=` when moving between the login and sign-up forms. */
export function useAuthHref(path: string) {
  const next = useNextParam();
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}
