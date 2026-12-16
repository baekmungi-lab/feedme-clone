// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { convertUrl, normalizeUrl, type ConvertDeps } from "@/lib/convert";

const ARTICLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Use the saw, fear the saw — Steph Ango</title>
  <meta name="author" content="Steph Ango">
  <meta property="og:title" content="Use the saw, fear the saw">
</head>
<body>
  <nav><a href="/">Home</a> <a href="/about">About</a></nav>
  <article>
    <h1>Use the saw, fear the saw</h1>
    <p>Powerful tools reward respect. A table saw can build a cabinet in an afternoon,
    and it can also take a finger in a second, so every cut starts with a plan.</p>
    <p>The same is true of software that acts for you. The more it can do, the more
    care it deserves, and the more deliberate your habits around it should be.</p>
    <p>Fear here is not avoidance. It is the attention that keeps you safe while you
    keep working with the tool you came to use.</p>
  </article>
  <footer>© 2026</footer>
</body>
</html>`;

const PUBLIC_IP = "93.184.215.14";

// "톱을 쓰되 톱을 두려워하라" in EUC-KR (from `iconv -t EUC-KR`).
const KOREAN_TITLE_EUC_KR = [
  0xc5, 0xe9, 0xc0, 0xbb, 0x20, 0xbe, 0xb2, 0xb5, 0xc7, 0x20, 0xc5, 0xe9, 0xc0,
  0xbb, 0x20, 0xb5, 0xce, 0xb7, 0xc1, 0xbf, 0xf6, 0xc7, 0xcf, 0xb6, 0xf3,
];

/** Encodes ASCII text as-is and the one Korean title as EUC-KR bytes. */
function encodeEucKr(html: string): Uint8Array<ArrayBuffer> {
  const [before, after] = html.split("톱을 쓰되 톱을 두려워하라");
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  return new Uint8Array([...ascii(before), ...KOREAN_TITLE_EUC_KR, ...ascii(after)]);
}

function htmlResponse(body: string, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

function deps(overrides: Partial<ConvertDeps> = {}): ConvertDeps {
  return {
    fetch: vi.fn(async () => htmlResponse(ARTICLE_HTML)),
    lookup: vi.fn(async () => [PUBLIC_IP]),
    ...overrides,
  };
}

describe("normalizeUrl", () => {
  test("스킴 없이 입력한 주소에 https://를 붙인다", () => {
    expect(normalizeUrl("  stephango.com/saw ")).toBe("https://stephango.com/saw");
  });

  test("포트가 붙은 주소의 호스트를 스킴으로 오인하지 않는다", () => {
    expect(normalizeUrl("example.com:8080/a")).toBe("https://example.com:8080/a");
  });

  test("이미 스킴이 있으면 앞뒤 공백만 지운다", () => {
    expect(normalizeUrl(" http://example.com/a ")).toBe("http://example.com/a");
  });
});

describe("convertUrl", () => {
  test("공개 글을 제목·저자·Markdown 본문으로 변환한다", async () => {
    const result = await convertUrl("https://stephango.com/saw", deps());

    expect(result).toMatchObject({
      ok: true,
      title: "Use the saw, fear the saw",
      author: "Steph Ango",
      url: "https://stephango.com/saw",
    });
    if (!result.ok) throw new Error("expected ok");
    expect(result.markdown).toContain("Powerful tools reward respect.");
    expect(result.markdown).not.toContain("© 2026");
  });

  test("스킴 없이 입력해도 https://로 가져온다", async () => {
    const d = deps();
    const result = await convertUrl("stephango.com/saw", d);

    expect(result).toMatchObject({ ok: true, url: "https://stephango.com/saw" });
    expect(d.fetch).toHaveBeenCalledWith(
      "https://stephango.com/saw",
      expect.anything()
    );
  });

  test("저자를 알 수 없으면 author가 비어 있다", async () => {
    const html = ARTICLE_HTML.replace(/<meta name="author"[^>]*>/, "").replace(
      " — Steph Ango",
      ""
    );
    const result = await convertUrl(
      "https://example.com/post",
      deps({ fetch: vi.fn(async () => htmlResponse(html)) })
    );

    expect(result).toMatchObject({ ok: true, author: "" });
  });

  test.each([
    ["빈 문자열", "   "],
    ["http(s)가 아닌 스킴", "ftp://example.com/file"],
    ["주소 형식이 아님", "https://exa mple.com"],
  ])("올바르지 않은 URL(%s)은 invalid_url로 거절한다", async (_, input) => {
    const d = deps();
    expect(await convertUrl(input, d)).toEqual({ ok: false, code: "invalid_url" });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  test.each([
    "http://localhost:3000/",
    "http://127.0.0.1/admin",
    "http://10.0.0.5/",
    "http://172.16.3.4/",
    "http://192.168.0.10/admin",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:c0a8:1]/",
    "http://[::127.0.0.1]/",
    "http://[64:ff9b::7f00:1]/",
    "http://[2002:7f00:1::]/",
    "http://0.0.0.0/",
  ])("내부 주소 %s는 가져오지 않는다", async (input) => {
    const d = deps({ lookup: vi.fn(async () => ["127.0.0.1"]) });
    expect(await convertUrl(input, d)).toEqual({
      ok: false,
      code: "blocked_address",
    });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  test("도메인이 내부 IP로 풀리면 가져오지 않는다", async () => {
    const d = deps({ lookup: vi.fn(async () => ["10.1.2.3"]) });
    expect(await convertUrl("https://intranet.example.com/", d)).toEqual({
      ok: false,
      code: "blocked_address",
    });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  test("리다이렉트 대상이 내부 주소면 따라가지 않는다", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://192.168.0.1/router" },
        })
    );
    const result = await convertUrl("https://short.example/abc", deps({ fetch }));

    expect(result).toEqual({ ok: false, code: "blocked_address" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("공개 주소로의 리다이렉트는 따라가서 변환한다", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: "/saw" },
        })
      )
      .mockResolvedValueOnce(htmlResponse(ARTICLE_HTML));
    const result = await convertUrl("https://stephango.com/old", deps({ fetch }));

    expect(result).toMatchObject({ ok: true, title: "Use the saw, fear the saw" });
    expect(fetch).toHaveBeenLastCalledWith(
      "https://stephango.com/saw",
      expect.anything()
    );
  });

  test("리다이렉트된 페이지의 상대 링크는 최종 주소를 기준으로 푼다", async () => {
    const html = ARTICLE_HTML.replace(
      "</article>",
      '<p>See <a href="notes.html">the notes</a> for details on every cut you make.</p></article>'
    );
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://blog.example.com/2026/saw/" },
        })
      )
      .mockResolvedValueOnce(htmlResponse(html));
    const result = await convertUrl("https://short.example/abc", deps({ fetch }));

    if (!result.ok) throw new Error("expected ok");
    expect(result.markdown).toContain(
      "[the notes](https://blog.example.com/2026/saw/notes.html)"
    );
  });

  test.each([
    ["content-type 헤더", { "content-type": "text/html; charset=euc-kr" }, "<meta charset=utf-8>"],
    ["meta charset", { "content-type": "text/html" }, '<meta http-equiv="Content-Type" content="text/html; charset=euc-kr">'],
  ])("%s의 문자 인코딩(EUC-KR)으로 본문을 읽는다", async (_, headers, meta) => {
    const html = ARTICLE_HTML.replace("<head>", `<head>${meta}`).replace(
      "<title>Use the saw, fear the saw — Steph Ango</title>",
      "<title>톱을 쓰되 톱을 두려워하라</title>"
    ).replace('<meta property="og:title" content="Use the saw, fear the saw">', "");
    // EUC-KR bytes for the Korean title, ASCII elsewhere.
    const encoded = encodeEucKr(html);
    const fetch = vi.fn(async () => new Response(encoded, { headers }));
    const result = await convertUrl("https://news.example.kr/1", deps({ fetch }));

    expect(result).toMatchObject({ ok: true, title: "톱을 쓰되 톱을 두려워하라" });
  });

  test("HTML이 아닌 응답은 not_html로 처리한다", async () => {
    const fetch = vi.fn(
      async () =>
        new Response("%PDF-1.7", { headers: { "content-type": "application/pdf" } })
    );
    expect(await convertUrl("https://example.com/report.pdf", deps({ fetch }))).toEqual(
      { ok: false, code: "not_html" }
    );
  });

  test.each([
    ["접속 실패", vi.fn(async () => Promise.reject(new TypeError("fetch failed")))],
    [
      "시간 초과",
      vi.fn(async () =>
        Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))
      ),
    ],
    ["오류 상태 코드", vi.fn(async () => htmlResponse("Not found", { status: 404 }))],
  ])("%s는 fetch_failed로 처리한다", async (_, fetch) => {
    expect(await convertUrl("https://example.com/", deps({ fetch }))).toEqual({
      ok: false,
      code: "fetch_failed",
    });
  });

  test("본문을 찾지 못하면 no_content로 처리한다", async () => {
    const fetch = vi.fn(async () =>
      htmlResponse("<html><head><title>App</title></head><body><div id=root></div></body></html>")
    );
    expect(await convertUrl("https://app.example.io/", deps({ fetch }))).toEqual({
      ok: false,
      code: "no_content",
    });
  });
});
