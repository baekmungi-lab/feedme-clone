"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";

/** Header link that marks itself as the current page for its path and below. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const current = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={buttonVariants({
        variant: "ghost",
        size: "sm",
        className: "aria-[current=page]:bg-muted",
      })}
    >
      {children}
    </Link>
  );
}
