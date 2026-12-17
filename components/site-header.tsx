import Link from "next/link";

import { LogoutButton } from "@/components/logout-button";
import { NavLink } from "@/components/nav-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  return (
    <header className="flex items-center justify-between gap-3">
      <Link href="/" className="flex items-center gap-2 font-semibold">
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-md bg-primary font-mono text-xs text-primary-foreground"
        >
          M↓
        </span>
        {/* Narrow screens keep the logo only so the account links fit. */}
        <span className="max-sm:sr-only">URL → Markdown</span>
      </Link>
      <nav aria-label="계정" className="flex items-center gap-1">
        {signedIn ? (
          <>
            <NavLink href="/saved">저장한 글</NavLink>
            <NavLink href="/settings">설정</NavLink>
            <LogoutButton />
          </>
        ) : (
          <Link href="/auth/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            로그인
          </Link>
        )}
        <ThemeToggle />
      </nav>
    </header>
  );
}
