import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { UrlToMarkdown } from "@/components/url-to-markdown";
import { Toaster } from "@/components/ui/toast";
import { findSavedAt, saveArticle } from "@/lib/saved-articles";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
let searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => searchParams,
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

vi.mock("@/lib/saved-articles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/saved-articles")>()),
  saveArticle: vi.fn(),
  findSavedAt: vi.fn(),
}));

const ARTICLE = {
  title: "Use the saw, fear the saw",
  author: "Steph Ango",
  url: "https://stephango.com/saw",
  markdown: "When I learned to use a table saw, fear came first.",
};

beforeEach(() => {
  searchParams = new URLSearchParams();
  sessionStorage.clear();
  vi.mocked(findSavedAt).mockResolvedValue(null);
  vi.mocked(saveArticle).mockResolvedValue({ id: "a1", saved_at: "2026-12-17T03:00:00Z" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ok: true, ...ARTICLE })))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function renderApp(signedIn: boolean) {
  render(
    <Toaster>
      <UrlToMarkdown signedIn={signedIn} />
    </Toaster>
  );
}

async function convert(signedIn: boolean) {
  const user = userEvent.setup();
  renderApp(signedIn);
  await user.type(screen.getByRole("textbox", { name: "웹 페이지 URL" }), ARTICLE.url);
  await user.click(screen.getByRole("button", { name: "변환" }));
  await screen.findByRole("heading", { level: 1, name: ARTICLE.title });
  return user;
}

function savePanel() {
  return within(screen.getByRole("complementary", { name: "내보내기" }));
}

test("저장 버튼은 저장 패널에서 복사하기보다 먼저 나온다", async () => {
  await convert(true);
  const buttons = savePanel().getAllByRole("button").map((b) => b.textContent);
  expect(buttons.slice(0, 3)).toEqual(["저장", "복사하기", ".md 다운로드"]);
});

test("저장하면 저장 중을 거쳐 저장됨이 되고 안내와 토스트를 보여준다", async () => {
  let finish!: (value: { id: string; saved_at: string }) => void;
  vi.mocked(saveArticle).mockImplementation(() => new Promise((r) => (finish = r)));
  const user = await convert(true);

  await user.click(await savePanel().findByRole("button", { name: "저장" }));
  expect(savePanel().getByRole("button", { name: "저장 중…" })).toBeDisabled();

  await act(async () => finish({ id: "a1", saved_at: "2026-12-17T03:00:00Z" }));
  expect(savePanel().getByRole("button", { name: "저장됨" })).toBeDisabled();
  expect(savePanel().getByRole("link", { name: "저장한 글" })).toHaveAttribute("href", "/saved");
  expect(await screen.findByText("저장했습니다")).toBeInTheDocument();
  expect(saveArticle).toHaveBeenCalledWith(expect.anything(), ARTICLE);

  await user.click(screen.getByRole("button", { name: "저장한 글 보기" }));
  expect(router.push).toHaveBeenCalledWith("/saved");
});

test("이미 저장한 URL이면 다시 저장 버튼과 처음 저장한 날짜를 보여준다", async () => {
  vi.mocked(findSavedAt).mockResolvedValue("2026-12-02T01:00:00Z");
  const user = await convert(true);

  const again = await savePanel().findByRole("button", { name: "다시 저장" });
  expect(
    savePanel().getByText(
      "2026년 12월 2일에 저장한 글입니다. 다시 저장하면 지금 내용으로 바뀝니다."
    )
  ).toBeInTheDocument();
  expect(findSavedAt).toHaveBeenCalledWith(expect.anything(), ARTICLE.url);

  await user.click(again);
  expect(await savePanel().findByRole("button", { name: "저장됨" })).toBeInTheDocument();
  expect(saveArticle).toHaveBeenCalledTimes(1);
});

test("저장에 실패하면 버튼을 되돌리고 오류를 알린다", async () => {
  vi.mocked(saveArticle).mockRejectedValue(new Error("network"));
  const user = await convert(true);

  await user.click(await savePanel().findByRole("button", { name: "저장" }));
  expect(await screen.findByText("저장하지 못했습니다")).toBeInTheDocument();
  expect(savePanel().getByRole("button", { name: "저장" })).toBeEnabled();
});

test("로그아웃 상태에서 저장하면 글을 맡겨 두고 로그인 화면으로 보낸다", async () => {
  const user = await convert(false);

  await user.click(savePanel().getByRole("button", { name: "저장" }));
  expect(router.push).toHaveBeenCalledWith("/auth/login?next=%2F%3Fsave%3Dpending");
  expect(JSON.parse(sessionStorage.getItem("saved-articles:pending")!)).toEqual(ARTICLE);
  expect(saveArticle).not.toHaveBeenCalled();
  expect(findSavedAt).not.toHaveBeenCalled();
});

test("로그인하고 돌아오면 맡겨 둔 글을 보여주고 바로 저장한다", async () => {
  sessionStorage.setItem("saved-articles:pending", JSON.stringify(ARTICLE));
  searchParams = new URLSearchParams("save=pending");
  renderApp(true);

  expect(await screen.findByRole("heading", { level: 1, name: ARTICLE.title })).toBeInTheDocument();
  expect(await savePanel().findByRole("button", { name: "저장됨" })).toBeDisabled();
  expect(await screen.findByText("로그인하고 이 글을 저장했습니다")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "웹 페이지 URL" })).toHaveValue(ARTICLE.url);
  expect(saveArticle).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith("/");
  expect(sessionStorage.getItem("saved-articles:pending")).toBeNull();
});

test("맡겨 둔 글이 있어도 돌아온 표시가 없으면 저장하지 않는다", async () => {
  sessionStorage.setItem("saved-articles:pending", JSON.stringify(ARTICLE));
  renderApp(true);

  await waitFor(() => expect(screen.getByText("웹 페이지를 Markdown으로")).toBeInTheDocument());
  expect(saveArticle).not.toHaveBeenCalled();
});

test("로그인하지 않고 돌아오면 글은 보여주되 저장하지 않는다", async () => {
  sessionStorage.setItem("saved-articles:pending", JSON.stringify(ARTICLE));
  searchParams = new URLSearchParams("save=pending");
  renderApp(false);

  expect(await screen.findByRole("heading", { level: 1, name: ARTICLE.title })).toBeInTheDocument();
  expect(savePanel().getByRole("button", { name: "저장" })).toBeEnabled();
  expect(saveArticle).not.toHaveBeenCalled();
});

test("저장 중에 지우면 늦게 온 저장 결과가 화면을 바꾸지 않는다", async () => {
  let finish!: (value: { id: string; saved_at: string }) => void;
  vi.mocked(saveArticle).mockImplementation(() => new Promise((r) => (finish = r)));
  const user = await convert(true);

  await user.click(await savePanel().findByRole("button", { name: "저장" }));
  await user.click(screen.getByRole("button", { name: "지우기" }));
  await act(async () => finish({ id: "a1", saved_at: "2026-12-17T03:00:00Z" }));

  expect(screen.getByText("웹 페이지를 Markdown으로")).toBeInTheDocument();
  expect(screen.queryByText("저장했습니다")).not.toBeInTheDocument();
});
