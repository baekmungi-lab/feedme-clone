import { ThemeToggle } from "@/components/theme-toggle";
import { UrlToMarkdown } from "@/components/url-to-markdown";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold">
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-md bg-primary font-mono text-xs text-primary-foreground"
          >
            M↓
          </span>
          URL → Markdown
        </p>
        <ThemeToggle />
      </header>
      <main>
        <UrlToMarkdown />
      </main>
    </div>
  );
}
