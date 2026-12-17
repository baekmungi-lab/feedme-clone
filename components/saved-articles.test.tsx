import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { SavedArticleList } from "@/components/saved-article-list";
import { SavedArticleView } from "@/components/saved-article-view";
import { Toaster } from "@/components/ui/toast";
import { deleteSavedArticle } from "@/lib/saved-articles";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/saved-articles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/saved-articles")>()),
  deleteSavedArticle: vi.fn(),
}));

const SAW = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Use the saw, fear the saw",
  author: "Steph Ango",
  url: "https://stephango.com/saw",
  saved_at: "2026-12-15T03:00:00Z",
};
const ENERGY = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "데이터센터 전력 수요",
  author: "",
  url: "https://news.example.kr/energy",
  saved_at: "2026-11-28T03:00:00Z",
};

let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.mocked(deleteSavedArticle).mockResolvedValue(undefined);
  writeText = vi.fn(async () => {});
});

afterEach(() => vi.clearAllMocks());

function renderList(articles = [SAW, ENERGY]) {
  const user = userEvent.setup();
  render(
    <Toaster>
      <SavedArticleList articles={articles} />
    </Toaster>
  );
  return user;
}

test("목록의 각 줄은 제목 링크와 사이트, 저자, 저장일을 보여준다", () => {
  renderList();
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByRole("link", { name: SAW.title })).toHaveAttribute(
    "href",
    `/saved/${SAW.id}`
  );
  expect(rows[0]).toHaveTextContent("stephango.com");
  expect(rows[0]).toHaveTextContent("Steph Ango");
  expect(rows[0]).toHaveTextContent("2026. 12. 15. 저장");
  // No author: the row skips it rather than leaving an empty slot.
  expect(within(rows[1]).getAllByText(/./, { selector: "p > span" })).toHaveLength(2);
});

test("저장한 글이 없으면 빈 상태와 변환하러 가는 버튼을 보여준다", () => {
  renderList([]);
  expect(screen.getByText("아직 저장한 글이 없습니다")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "글 변환하러 가기" })).toHaveAttribute("href", "/");
});

test("삭제는 제목을 담은 확인 창을 띄우고, 취소하면 아무것도 지우지 않는다", async () => {
  const user = renderList();
  await user.click(screen.getByRole("button", { name: `“${SAW.title}” 삭제` }));

  const dialog = await screen.findByRole("alertdialog", { name: "이 글을 삭제할까요?" });
  expect(dialog).toHaveTextContent(`“${SAW.title}” 글이 저장한 글에서 사라집니다. 되돌릴 수 없습니다.`);
  await user.click(within(dialog).getByRole("button", { name: "취소" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(deleteSavedArticle).not.toHaveBeenCalled();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test("삭제를 확인하면 줄이 사라지고 토스트를 보이며 목록을 새로 읽는다", async () => {
  const user = renderList();
  await user.click(screen.getByRole("button", { name: `“${SAW.title}” 삭제` }));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "삭제" }));

  expect(await screen.findByText("삭제했습니다")).toBeInTheDocument();
  expect(deleteSavedArticle).toHaveBeenCalledWith(expect.anything(), SAW.id);
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(router.refresh).toHaveBeenCalled();
});

test("마지막 글을 지우면 빈 상태가 된다", async () => {
  const user = renderList([SAW]);
  await user.click(screen.getByRole("button", { name: `“${SAW.title}” 삭제` }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));
  expect(await screen.findByText("아직 저장한 글이 없습니다")).toBeInTheDocument();
});

test("삭제에 실패하면 창을 열어 둔 채 오류를 알리고 줄을 남긴다", async () => {
  vi.mocked(deleteSavedArticle).mockRejectedValue(new Error("network"));
  const user = renderList();
  await user.click(screen.getByRole("button", { name: `“${SAW.title}” 삭제` }));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "삭제" }));

  expect(await screen.findByText("삭제하지 못했습니다")).toBeInTheDocument();
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  expect(screen.getAllByRole("listitem", { hidden: true })).toHaveLength(2);
});

function renderView() {
  const user = userEvent.setup();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(
    <Toaster>
      <SavedArticleView article={{ ...SAW, markdown: "본문입니다." }} />
    </Toaster>
  );
  return user;
}

test("저장한 글 보기는 저장일, 내보내기, 원문 열기, 삭제를 저장 패널에 둔다", async () => {
  const user = renderView();
  const panel = within(screen.getByRole("complementary", { name: "내보내기" }));

  expect(screen.getByRole("heading", { level: 1, name: SAW.title })).toBeInTheDocument();
  expect(panel.getByText("2026년 12월 15일 저장")).toBeInTheDocument();
  expect(panel.getByRole("link", { name: "원문 열기" })).toHaveAttribute("href", SAW.url);
  expect(panel.getByRole("link", { name: "원문 열기" })).toHaveAttribute("target", "_blank");

  await user.click(panel.getByRole("button", { name: "복사하기" }));
  expect(writeText).toHaveBeenCalledWith(
    ["# Use the saw, fear the saw", "", "- 저자: Steph Ango", "- 원문: https://stephango.com/saw", "", "본문입니다."].join("\n")
  );
});

test("저장한 글 보기에서 삭제를 확인하면 목록으로 이동한다", async () => {
  const user = renderView();
  await user.click(screen.getByRole("button", { name: "삭제" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));

  expect(await screen.findByText("삭제했습니다")).toBeInTheDocument();
  expect(router.push).toHaveBeenCalledWith("/saved");
});
