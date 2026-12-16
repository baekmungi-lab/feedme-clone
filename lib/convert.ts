import { isIP } from "node:net";

import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";

export type ConvertErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "fetch_failed"
  | "not_html"
  | "too_large"
  | "no_content";

export type ConvertResult =
  | { ok: true; title: string; author: string; url: string; markdown: string }
  | { ok: false; code: ConvertErrorCode };

export type ConvertDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Resolves a hostname to every IP address it points at. */
  lookup: (hostname: string) => Promise<string[]>;
};

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

class ConvertError extends Error {
  constructor(readonly code: ConvertErrorCode) {
    super(code);
  }
}

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  return /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function convertUrl(
  input: string,
  deps: ConvertDeps
): Promise<ConvertResult> {
  try {
    if (!input.trim()) throw new ConvertError("invalid_url");
    const url = normalizeUrl(input);
    const html = await fetchHtml(parseHttpUrl(url), deps);

    const { document } = parseHTML(html);
    const result = await Defuddle(document as unknown as Document, url, {
      markdown: true,
    });
    const markdown = result.content.trim();
    if (!markdown) throw new ConvertError("no_content");

    return {
      ok: true,
      title: result.title?.trim() ?? "",
      author: result.author?.trim() ?? "",
      url,
      markdown,
    };
  } catch (error) {
    if (error instanceof ConvertError) return { ok: false, code: error.code };
    throw error;
  }
}

function parseHttpUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConvertError("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConvertError("invalid_url");
  }
  return url;
}

async function fetchHtml(start: URL, deps: ConvertDeps): Promise<string> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url, deps);

    let response: Response;
    try {
      response = await deps.fetch(url.href, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; url-to-markdown)",
          accept: "text/html,application/xhtml+xml",
        },
      });
    } catch {
      throw new ConvertError("fetch_failed");
    }

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      url = parseHttpUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) throw new ConvertError("fetch_failed");

    const type = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) {
      throw new ConvertError("not_html");
    }
    return readLimited(response);
  }
  throw new ConvertError("fetch_failed");
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new ConvertError("too_large");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ConvertError) throw error;
    throw new ConvertError("fetch_failed");
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function assertPublicHost(url: URL, deps: ConvertDeps) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new ConvertError("blocked_address");
  }
  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await deps.lookup(host);
    } catch {
      throw new ConvertError("fetch_failed");
    }
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new ConvertError("blocked_address");
  }
}

/** Loopback, private, link-local, CGNAT, unspecified, and their IPv6 forms. */
export function isPrivateAddress(address: string): boolean {
  // IPv4-mapped IPv6, in dotted (::ffff:127.0.0.1) or hex (::ffff:7f00:1) form.
  const mapped = address.toLowerCase().match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([\da-f]{1,4}):([\da-f]{1,4}))$/);
  if (mapped) {
    if (mapped[1]) return isPrivateAddress(mapped[1]);
    const hi = parseInt(mapped[2], 16);
    const lo = parseInt(mapped[3], 16);
    return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }

  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (isIP(address) === 6) {
    const v6 = address.toLowerCase();
    return (
      v6 === "::" ||
      v6 === "::1" ||
      /^f[cd]/.test(v6) ||
      /^fe[89ab]/.test(v6)
    );
  }
  return true;
}
