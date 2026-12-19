/**
 * Fetches a web page (or a PDF/EPUB/Word file at a link) for "Listen to a
 * link". The browser can't read other sites directly, so this route does it
 * and returns the raw bytes; the article is pulled out in the browser.
 *
 * Safety: only http(s), only public addresses (no localhost, private ranges
 * or cloud metadata), every redirect re-checked, a size cap and a timeout.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";

import { isSameOrigin } from "@/lib/ai/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Vercel caps function responses at about 4.5 MB. */
const MAX_BYTES = 4_200_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;

const ALLOWED_TYPES = [
  "text/html",
  "application/xhtml+xml",
  "text/plain",
  "text/markdown",
  "application/pdf",
  "application/epub+zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/octet-stream",
];

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateV4(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchError("Only http and https links work.", 400);
  if (url.username || url.password) throw new FetchError("Links with a password in them aren't supported.", 400);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new FetchError("That address isn't on the public internet.", 400);
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new FetchError("That website couldn't be found. Check the link.", 404);
  if (addresses.some((a) => privateAddress(a.address))) {
    throw new FetchError("That address isn't on the public internet.", 400);
  }
}

class FetchError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  let target: URL;
  try {
    const body = (await request.json()) as { url?: unknown };
    if (typeof body.url !== "string" || body.url.length > 2048) throw new Error();
    target = new URL(body.url.trim());
  } catch {
    return NextResponse.json({ error: "That doesn't look like a web link." }, { status: 400 });
  }

  try {
    let response: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      await assertPublic(target);
      response = await fetch(target, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; CharmoraReader/1.0; +reading a page aloud for a listener)",
          Accept: "text/html,application/xhtml+xml,application/pdf,application/epub+zip,text/plain;q=0.9,*/*;q=0.5",
          "Accept-Language": request.headers.get("accept-language") ?? "en",
        },
      });
      if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
        target = new URL(response.headers.get("location")!, target);
        continue;
      }
      break;
    }
    if (!response || (response.status >= 300 && response.status < 400)) {
      throw new FetchError("That link redirects too many times.", 502);
    }
    if (response.status === 401 || response.status === 403) {
      throw new FetchError("That site doesn't let readers in without signing in, so it can't be read from here.", 502);
    }
    if (!response.ok) throw new FetchError(`The site answered with an error (${response.status}).`, 502);

    const type = (response.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.includes(type)) {
      throw new FetchError("That link isn't a web page or a document Charmora can read.", 415);
    }
    const declared = Number(response.headers.get("content-length"));
    if (declared > MAX_BYTES) throw new FetchError("That file is too big to fetch here. Download it and open the file instead.", 413);

    // Read with a running cap, since content-length can be missing or wrong.
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) {
          await reader.cancel();
          throw new FetchError("That file is too big to fetch here. Download it and open the file instead.", 413);
        }
        chunks.push(value);
      }
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const charset = /charset=([^;]+)/i.exec(response.headers.get("content-type") ?? "")?.[1]?.trim();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": type,
        "X-Final-Url": encodeURI(target.toString()),
        ...(charset ? { "X-Charset": charset } : {}),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof FetchError) return NextResponse.json({ error: error.message }, { status: error.status });
    const name = (error as Error).name;
    if (name === "TimeoutError" || name === "AbortError") {
      return NextResponse.json({ error: "That site took too long to answer." }, { status: 504 });
    }
    return NextResponse.json({ error: "That page couldn't be fetched. Check the link and try again." }, { status: 502 });
  }
}
