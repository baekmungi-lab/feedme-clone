// @vitest-environment node
import { expect, test } from "vitest";

import { POST } from "@/app/api/convert/route";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/convert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

test("변환 API는 거절한 주소를 오류 코드와 함께 400으로 돌려준다", async () => {
  const response = await post({ url: "http://127.0.0.1/admin" });

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ ok: false, code: "blocked_address" });
});

test("변환 API는 url이 없는 요청을 invalid_url로 거절한다", async () => {
  const response = await post("not json");

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ ok: false, code: "invalid_url" });
});
