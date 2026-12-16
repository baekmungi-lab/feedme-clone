import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppThemeProvider } from "@/components/theme-provider";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ThemeToggle } from "@/components/theme-toggle";

function mockSystemDark(dark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("dark") ? dark : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    }))
  );
}

function renderToggle() {
  render(
    <AppThemeProvider>
      <ThemeToggle />
    </AppThemeProvider>
  );
  return screen.getByRole("button", { name: "다크모드 전환" });
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("저장된 값이 없으면 시스템 설정(다크)을 따른다", async () => {
  mockSystemDark(true);
  renderToggle();

  await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
});

test("토글하면 라이트와 다크가 바뀌고 고른 값을 기억한다", async () => {
  mockSystemDark(false);
  const user = userEvent.setup();
  const button = renderToggle();
  await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));

  await user.click(button);
  await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  expect(localStorage.getItem("theme")).toBe("dark");

  await user.click(button);
  await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
  expect(localStorage.getItem("theme")).toBe("light");
});
