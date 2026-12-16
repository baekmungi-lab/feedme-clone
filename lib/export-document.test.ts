import { describe, expect, test } from "vitest";

import {
  buildExportDocument,
  downloadFileName,
  withPrompt,
} from "@/lib/export-document";

const article = {
  title: "Use the saw, fear the saw",
  author: "Steph Ango",
  url: "https://stephango.com/saw",
  markdown: "When I learned to use a table saw...\n\n## Habits\n\nRespect the tool.",
};

describe("buildExportDocument", () => {
  test("제목, 저자, 원문 URL 다음에 본문을 둔다", () => {
    expect(buildExportDocument(article)).toBe(
      [
        "# Use the saw, fear the saw",
        "",
        "- 저자: Steph Ango",
        "- 원문: https://stephango.com/saw",
        "",
        "When I learned to use a table saw...",
        "",
        "## Habits",
        "",
        "Respect the tool.",
      ].join("\n")
    );
  });

  test("저자를 모르면 저자 줄을 뺀다", () => {
    expect(buildExportDocument({ ...article, author: "" })).toBe(
      [
        "# Use the saw, fear the saw",
        "",
        "- 원문: https://stephango.com/saw",
        "",
        "When I learned to use a table saw...",
        "",
        "## Habits",
        "",
        "Respect the tool.",
      ].join("\n")
    );
  });
});

describe("withPrompt", () => {
  test("프롬프트를 첫 줄에 두고 빈 줄 하나 뒤에 문서를 붙인다", () => {
    expect(withPrompt("요약해줘", "# 제목\n\n본문")).toBe("요약해줘\n\n# 제목\n\n본문");
  });

  test("프롬프트가 비어 있으면 문서만 돌려준다", () => {
    expect(withPrompt("   ", "# 제목\n\n본문")).toBe("# 제목\n\n본문");
  });
});

describe("downloadFileName", () => {
  test("페이지 제목으로 .md 파일 이름을 만든다", () => {
    expect(downloadFileName(article.title, article.url)).toBe(
      "Use the saw, fear the saw.md"
    );
  });

  test("파일 이름에 쓸 수 없는 문자를 지운다", () => {
    expect(downloadFileName('A/B: "C" <D>?', article.url)).toBe("AB C D.md");
  });

  test("제목이 없으면 도메인 이름을 쓴다", () => {
    expect(downloadFileName("", "https://www.example.com/post/1")).toBe(
      "www.example.com.md"
    );
  });
});
