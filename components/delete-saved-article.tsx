"use client";

import * as React from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { deleteSavedArticle } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/client";

type Props = {
  id: string;
  title: string;
  /** The button that opens the confirmation, and what it shows. */
  trigger: React.ReactElement;
  children: React.ReactNode;
  onDeleted: () => void;
};

/** Confirms, then permanently deletes one saved article. */
export function DeleteSavedArticle({ id, title, trigger, children, onDeleted }: Props) {
  const [open, setOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  async function confirm() {
    setDeleting(true);
    try {
      await deleteSavedArticle(createClient(), id);
    } catch {
      setDeleting(false);
      toast.add({
        title: "삭제하지 못했습니다",
        description: "잠시 뒤 다시 시도해 주세요.",
        type: "error",
      });
      return;
    }
    setOpen(false);
    setDeleting(false);
    toast.add({ title: "삭제했습니다", type: "success" });
    onDeleted();
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogTrigger render={trigger}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>이 글을 삭제할까요?</AlertDialogTitle>
          <AlertDialogDescription className="break-keep">
            “{title}” 글이 저장한 글에서 사라집니다. 되돌릴 수 없습니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>취소</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={deleting}>
            {deleting && <Spinner data-icon="inline-start" aria-hidden role={undefined} />}
            삭제
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
