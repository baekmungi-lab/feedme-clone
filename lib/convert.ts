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
  // "host:8080" is a port, not a scheme.
  return /^[a-z][a-z\d+.-]*:(?!\d)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function convertUrl(
  input: string,
  deps: ConvertDeps
): Promise<ConvertResult> {
  try {
    if (!input.trim()) throw new ConvertError("invalid_url");
    const url = normalizeUrl(input);
    const page = await fetchHtml(parseHttpUrl(url), deps);

    const { document } = parseHTML(page.html);
    // Relative links resolve against where redirects ended, not the typed address.
    const result = await Defuddle(document as unknown as Document, page.url, {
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

async function fetchHtml(
  start: URL,
  deps: ConvertDeps
): Promise<{ html: string; url: string }> {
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
    return { html: decodeHtml(await readLimited(response), type), url: url.href };
  }
  throw new ConvertError("fetch_failed");
}

async function readLimited(response: Response): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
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
  return Buffer.concat(chunks);
}

/** Decodes with the charset from the header, else from a meta tag, else UTF-8. */
function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
  const charset =
    /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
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
    const x = ipv6Hextets(address);
    const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
    const zeroUpTo = (n: number) => x.slice(0, n).every((part) => part === 0);
    // ::, ::1, IPv4-compatible ::a.b.c.d and IPv4-mapped ::ffff:a.b.c.d
    if (zeroUpTo(5) && (x[5] === 0 || x[5] === 0xffff)) {
      return (x[5] === 0 && x[6] === 0) || isPrivateAddress(v4(x[6], x[7]));
    }
    if (x[0] === 0x64 && x[1] === 0xff9b && x.slice(2, 6).every((p) => p === 0)) {
      return isPrivateAddress(v4(x[6], x[7])); // NAT64
    }
    if (x[0] === 0x2002) return isPrivateAddress(v4(x[1], x[2])); // 6to4
    return (
      (x[0] & 0xfe00) === 0xfc00 || // unique local
      (x[0] & 0xffc0) === 0xfe80 || // link-local
      (x[0] & 0xffc0) === 0xfec0 || // site-local
      (x[0] & 0xff00) === 0xff00 // multicast
    );
  }
  return true;
}

/** Expands an IPv6 address into its eight 16-bit parts. */
function ipv6Hextets(address: string): number[] {
  // The URL parser canonicalizes dotted tails (::ffff:1.2.3.4) into hex.
  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const [head, tail] = canonical.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const gap = tail === undefined ? [] : Array(8 - front.length - back.length).fill("0");
  return [...front, ...gap, ...back].map((part) => parseInt(part, 16));
}
