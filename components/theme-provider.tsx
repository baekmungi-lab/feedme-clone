"use client";

import { ThemeProvider } from "next-themes";

/** Follows the system scheme until the user picks one, then remembers it. */
export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </ThemeProvider>
  );
}
