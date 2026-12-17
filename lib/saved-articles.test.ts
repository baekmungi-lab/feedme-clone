import { beforeEach, expect, test, vi } from "vitest";

import {
  formatLongDate,
  formatShortDate,
  getSavedArticle,
  LOGIN_TO_SAVE_PATH,
  peekPendingSave,
  stashPendingSave,
  takePendingSave,
} from "@/lib/saved-articles";

const ARTICLE = { title: "제목", author: "", url: "https://example.com/a", markdown: "본문" };

beforeEach(() => sessionStorage.clear());

test("저장일은 한국 시간 기준으로 목록용과 글 보기용 형식을 만든다", () => {
  // 2026-12-15 16:30 UTC is already 12월 16일 in Seoul.
  expect(formatShortDate("2026-12-15T16:30:00Z")).toBe("2026. 12. 16.");
  expect(formatLongDate("2026-12-15T16:30:00Z")).toBe("2026년 12월 16일");
});

test("로그인 화면은 돌아올 곳으로 이어서 저장할 홈 주소를 받는다", () => {
  expect(LOGIN_TO_SAVE_PATH).toBe("/auth/login?next=%2F%3Fsave%3Dpending");
});

test("맡겨 둔 글은 한 번 꺼내면 사라진다", () => {
  stashPendingSave(ARTICLE);
  expect(peekPendingSave()).toEqual(ARTICLE);
  expect(takePendingSave()).toEqual(ARTICLE);
  expect(takePendingSave()).toBeNull();
});

test("깨진 값이 맡겨져 있으면 없는 것으로 본다", () => {
  sessionStorage.setItem("saved-articles:pending", "{not json");
  expect(peekPendingSave()).toBeNull();
  sessionStorage.setItem("saved-articles:pending", JSON.stringify({ title: "x" }));
  expect(peekPendingSave()).toBeNull();
});

test("형식이 맞지 않는 글 id는 조회하지 않고 없는 글로 본다", async () => {
  const from = vi.fn();
  expect(await getSavedArticle({ from } as never, "not-a-uuid")).toBeNull();
  expect(await getSavedArticle({ from } as never, "-".repeat(36))).toBeNull();
  expect(from).not.toHaveBeenCalled();
});
