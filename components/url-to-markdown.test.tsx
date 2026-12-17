import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { UrlToMarkdown } from "@/components/url-to-markdown";
import { Toaster } from "@/components/ui/toast";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const ARTICLE = {
  ok: true,
  title: "Use the saw, fear the saw",
  author: "Steph Ango",
  url: "https://stephango.com/saw",
  markdown: "When I learned to use a table saw, fear came first.\n\n## Habits\n\nRespect the tool.",
};

const EXPORTED = [
  "# Use the saw, fear the saw",
  "",
  "- 저자: Steph Ango",
  "- 원문: https://stephango.com/saw",
  "",
  ARTICLE.markdown,
].join("\n");

let writeText: ReturnType<typeof vi.fn>;
let open: ReturnType<typeof vi.fn>;

function respond(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  writeText = vi.fn(async () => {});
  open = vi.fn(() => null);
  vi.stubGlobal("fetch", respond(ARTICLE));
  vi.stubGlobal("open", open);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const user = userEvent.setup();
  // userEvent.setup() installs its own clipboard stub, so ours goes on afterwards.
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  render(
    <Toaster>
      <UrlToMarkdown signedIn={false} />
    </Toaster>
  );
  const input = screen.getByRole("textbox", { name: "웹 페이지 URL" });
  const convert = screen.getByRole("button", { name: "변환" });
  return { user, input, convert };
}

async function convertArticle(url = "https://stephango.com/saw") {
  const ctx = setup();
  await ctx.user.type(ctx.input, url);
  await ctx.user.click(ctx.convert);
  await screen.findByRole("heading", { level: 1, name: ARTICLE.title });
  return ctx;
}

test("URL을 변환하면 제목, 저자, 렌더링된 본문을 보여준다", async () => {
  await convertArticle();

  expect(screen.getByText("Steph Ango")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 2, name: "Habits" })).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(
    "/api/convert",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ url: "https://stephango.com/saw" }),
    })
  );
});

test("Enter로도 변환한다", async () => {
  const { user, input } = setup();
  await user.type(input, "https://stephango.com/saw{Enter}");

  expect(
    await screen.findByRole("heading", { level: 1, name: ARTICLE.title })
  ).toBeInTheDocument();
});

test("저자를 모르면 저자 줄을 표시하지 않는다", async () => {
  vi.stubGlobal("fetch", respond({ ...ARTICLE, author: "" }));
  await convertArticle();

  expect(screen.queryByText(/저자/)).not.toBeInTheDocument();
});

test("URL이 비어 있으면 변환 버튼이 비활성이다", async () => {
  const { user, input, convert } = setup();
  expect(convert).toBeDisabled();

  await user.type(input, "   ");
  expect(convert).toBeDisabled();
});

test("변환 중에는 로딩 상태를 보이고 다시 실행할 수 없다", async () => {
  let resolve!: (r: Response) => void;
  const pending = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
  vi.stubGlobal("fetch", pending);
  const { user, input } = setup();

  await user.type(input, "https://stephango.com/saw");
  await user.click(screen.getByRole("button", { name: "변환" }));

  expect(screen.getByRole("status", { name: "변환 중" })).toBeInTheDocument();
  const busy = screen.getByRole("button", { name: /변환 중/ });
  expect(busy).toBeDisabled();
  await user.type(input, "{Enter}");
  expect(pending).toHaveBeenCalledTimes(1);

  await act(async () => resolve(new Response(JSON.stringify(ARTICLE))));
  expect(
    await screen.findByRole("heading", { level: 1, name: ARTICLE.title })
  ).toBeInTheDocument();
});

test("변환 중에 입력창을 고쳐 써도 결과가 도착하며 그 입력을 덮어쓰지 않는다", async () => {
  let resolve!: (r: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (resolve = r))));
  const { user, input } = setup();

  await user.type(input, "stephango.com/saw{Enter}");
  await user.clear(input);
  await user.type(input, "example.com/next");
  await act(async () => resolve(new Response(JSON.stringify(ARTICLE))));
  await screen.findByRole("heading", { level: 1, name: ARTICLE.title });

  expect(input).toHaveValue("example.com/next");
});

test("지우기는 입력, 결과, 직접 입력 문장을 비우고 프롬프트 선택은 유지한다", async () => {
  const { user, input } = await convertArticle();
  await user.click(screen.getByRole("button", { name: "직접 입력" }));
  await user.type(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" }), "세 줄로");

  await user.click(screen.getByRole("button", { name: "지우기" }));

  expect(input).toHaveValue("");
  expect(screen.queryByRole("heading", { level: 1, name: ARTICLE.title })).not.toBeInTheDocument();
  expect(screen.getByText("웹 페이지를 Markdown으로")).toBeInTheDocument();

  await user.type(input, "https://stephango.com/saw{Enter}");
  await screen.findByRole("heading", { level: 1, name: ARTICLE.title });
  expect(screen.getByRole("button", { name: "직접 입력" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" })).toHaveValue("");
});

test("지우기는 오류 메시지도 비운다", async () => {
  vi.stubGlobal("fetch", respond({ ok: false, code: "no_content" }, 400));
  const { user, input } = setup();
  await user.type(input, "https://app.example.io{Enter}");
  await screen.findByRole("alert");

  await user.click(screen.getByRole("button", { name: "지우기" }));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("복사하기는 내보낼 문서를 클립보드에 넣고 알린다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "복사하기" }));

  expect(writeText).toHaveBeenCalledWith(EXPORTED);
  expect(await screen.findByText("Markdown을 복사했습니다")).toBeInTheDocument();
});

test(".md 다운로드는 내보낼 문서를 제목 이름의 파일로 내려받는다", async () => {
  const blobs: Blob[] = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return "blob:mock";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const clicks: HTMLAnchorElement[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push(this);
  });
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: ".md 다운로드" }));

  expect(clicks[0].download).toBe("Use the saw, fear the saw.md");
  expect(await blobs[0].text()).toBe(EXPORTED);
});

test("프롬프트를 고르고 ChatGPT로 열면 프롬프트와 문서를 복사하고 새 대화 탭을 연다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "요약해줘" }));
  await user.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));

  expect(writeText).toHaveBeenCalledWith(`요약해줘\n\n${EXPORTED}`);
  expect(open).toHaveBeenCalledWith("https://chatgpt.com/", "_blank", "noopener,noreferrer");
  expect(await screen.findByText(/새 탭의 ChatGPT 대화창에 붙여넣기만 하세요/)).toBeInTheDocument();
});

test("Claude로 열기도 같은 방식으로 Claude 새 대화를 연다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "쉽게 설명해줘" }));
  await user.click(screen.getByRole("button", { name: "Claude로 열기" }));

  expect(writeText).toHaveBeenCalledWith(`쉽게 설명해줘\n\n${EXPORTED}`);
  expect(open).toHaveBeenCalledWith("https://claude.ai/new", "_blank", "noopener,noreferrer");
});

test("프롬프트가 없음이면 내보낼 문서만 넘긴다", async () => {
  const { user } = await convertArticle();

  expect(screen.getByRole("button", { name: "없음" })).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));

  expect(writeText).toHaveBeenCalledWith(EXPORTED);
});

test("직접 입력을 고를 때만 입력창이 보이고, 입력한 문장이 문서 앞에 붙는다", async () => {
  const { user } = await convertArticle();
  expect(screen.queryByRole("textbox", { name: "직접 입력한 프롬프트" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "직접 입력" }));
  await user.type(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" }), "핵심만 세 줄로");
  await user.click(screen.getByRole("button", { name: "Claude로 열기" }));

  expect(writeText).toHaveBeenCalledWith(`핵심만 세 줄로\n\n${EXPORTED}`);
});

test("직접 입력이 비어 있으면 프롬프트 없이 넘긴다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "직접 입력" }));
  await user.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));

  expect(writeText).toHaveBeenCalledWith(EXPORTED);
});

test("프롬프트는 복사하기에는 붙지 않는다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "요약해줘" }));
  await user.click(screen.getByRole("button", { name: "복사하기" }));

  expect(writeText).toHaveBeenCalledWith(EXPORTED);
});

test("이미 선택한 프롬프트를 다시 눌러도 선택이 풀리지 않는다", async () => {
  const { user } = await convertArticle();

  await user.click(screen.getByRole("button", { name: "요약해줘" }));
  await user.click(screen.getByRole("button", { name: "요약해줘" }));

  expect(screen.getByRole("button", { name: "요약해줘" })).toHaveAttribute("aria-pressed", "true");
});

test.each([
  ["invalid_url", "올바른 URL이 아닙니다"],
  ["blocked_address", "이 주소는 가져올 수 없습니다"],
  ["fetch_failed", "페이지에 연결하지 못했습니다"],
  ["not_html", "웹 페이지가 아닙니다"],
  ["no_content", "본문을 찾지 못했습니다"],
])("%s 오류는 '%s'로 알리고 다시 변환할 수 있다", async (code, title) => {
  vi.stubGlobal("fetch", respond({ ok: false, code }, 400));
  const { user, input } = setup();

  await user.type(input, "https://example.com/x{Enter}");

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(title)).toBeInTheDocument();

  vi.stubGlobal("fetch", respond(ARTICLE));
  await user.click(screen.getByRole("button", { name: "변환" }));
  expect(
    await screen.findByRole("heading", { level: 1, name: ARTICLE.title })
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("서버에 닿지 못해도 오류로 알린다", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
  const { user, input } = setup();

  await user.type(input, "https://example.com/x{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent("페이지에 연결하지 못했습니다");
});

test("본문에 든 스크립트와 이벤트 속성은 실행되지 않는다", async () => {
  (window as unknown as { __pwned?: boolean }).__pwned = false;
  vi.stubGlobal(
    "fetch",
    respond({
      ...ARTICLE,
      markdown:
        'Hello <script>window.__pwned = true</script>\n\n<img src="x" onerror="window.__pwned = true">\n\n[click](javascript:window.__pwned=true)',
    })
  );
  const { container } = render(<div />);
  await convertArticle();

  await waitFor(() => expect(screen.getByText(/Hello/)).toBeInTheDocument());
  const doc = document.body;
  expect(doc.querySelector("article script")).toBeNull();
  expect(doc.querySelector("article [onerror]")).toBeNull();
  expect(screen.getByText("click").closest("a")?.getAttribute("href") ?? "").not.toMatch(/^javascript:/i);
  expect((window as unknown as { __pwned?: boolean }).__pwned).toBe(false);
  container.remove();
});

test("본문 링크는 새 탭으로 열린다", async () => {
  vi.stubGlobal(
    "fetch",
    respond({ ...ARTICLE, markdown: "Read [the docs](https://example.com/docs)." })
  );
  await convertArticle();

  const link = screen.getByRole("link", { name: "the docs" });
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
});
