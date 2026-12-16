"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

type Props = { userId: string; email: string; displayName: string };

export function SettingsForm({ userId, email, displayName }: Props) {
  const [name, setName] = useState(displayName);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatus(null);
    const { error } = await createClient()
      .from("profiles")
      .update({ display_name: name.trim() || null })
      .eq("id", userId);
    setIsSaving(false);
    if (error) {
      setStatus({ ok: false, text: "저장하지 못했습니다." });
      return;
    }
    setStatus({ ok: true, text: "저장했습니다." });
    router.refresh();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-medium tracking-normal">설정</CardTitle>
        <CardDescription>표시 이름을 바꿀 수 있습니다.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="flex flex-col gap-6">
          <div className="grid gap-2">
            <Label htmlFor="email">이메일</Label>
            <Input id="email" type="email" value={email} readOnly disabled />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="display-name">표시 이름</Label>
            <Input
              id="display-name"
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {status && (
            <p
              role={status.ok ? "status" : "alert"}
              className={status.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}
            >
              {status.text}
            </p>
          )}
          <Button type="submit" disabled={isSaving}>
            {isSaving ? "저장 중…" : "저장"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
