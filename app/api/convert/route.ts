import { lookup } from "node:dns/promises";

import { convertUrl } from "@/lib/convert";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const url =
    body && typeof body === "object" && "url" in body && typeof body.url === "string"
      ? body.url
      : "";

  const result = await convertUrl(url, {
    fetch: (target, init) => fetch(target, init),
    lookup: async (hostname) =>
      (await lookup(hostname, { all: true })).map((entry) => entry.address),
  });

  return Response.json(result, { status: result.ok ? 200 : 400 });
}
