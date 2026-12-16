import { expect, test } from "@playwright/test";

test("홈 화면이 열리고 URL 입력창과 변환 전 안내가 보인다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("URL → Markdown");
  await expect(page.getByRole("textbox", { name: "웹 페이지 URL" })).toBeVisible();
  await expect(page.getByText("웹 페이지를 Markdown으로")).toBeVisible();
});
