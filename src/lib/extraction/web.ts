/**
 * "Listen to a link": fetch a page through /api/fetch-page, then pull out the
 * article with Mozilla's Readability (the engine behind Firefox Reader View),
 * dropping menus, ads and footers.
 */
import type { ExtractedDocument } from "@/lib/types";
import { uid } from "@/lib/utils";
import { buildChapters } from "./chapters";
import { htmlToBlocks } from "./docx";
import { countWords, normalizeWhitespace } from "./segment";

export type FetchedLink =
  | { kind: "page"; html: string; url: string }
  | { kind: "file"; file: File; url: string };

/** Accepts "example.com/post" as well as full links; finds a link inside shared text. */
export function normalizeLink(input: string): string | null {
  const found = input.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? input.trim();
  if (!found || /\s/.test(found)) return null;
  const candidate = /^https?:\/\//i.test(found) ? found : `https://${found}`;
  try {
    const url = new URL(candidate);
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function decode(bytes: ArrayBuffer, charset?: string | null): string {
  let label = charset?.toLowerCase();
  if (!label) {
    // Look for <meta charset> in the first few KB.
    const head = new TextDecoder("latin1").decode(bytes.slice(0, 4096));
    label = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1]?.toLowerCase();
  }
  try {
    return new TextDecoder(label || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/epub+zip": "epub",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
};

export async function fetchLink(url: string, signal?: AbortSignal): Promise<FetchedLink> {
  const response = await fetch("/api/fetch-page", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "That page couldn't be fetched.");
  }
  const finalUrl = decodeURI(response.headers.get("x-final-url") ?? url);
  const type = response.headers.get("content-type")?.split(";")[0] ?? "";
  const bytes = await response.arrayBuffer();

  let ext = FILE_TYPES[type];
  if (type === "application/octet-stream") {
    ext = /\.(pdf|epub|docx|txt|md)(?:$|\?)/i.exec(new URL(finalUrl).pathname)?.[1]?.toLowerCase() ?? "";
    if (!ext) throw new Error("That link isn't a web page or a document Charmora can read.");
  }
  if (ext) {
    const last = decodeURIComponent(new URL(finalUrl).pathname.split("/").pop() || "");
    const name = last && last.includes(".") ? last : `${new URL(finalUrl).hostname}.${ext}`;
    return { kind: "file", file: new File([bytes], name, { type }), url: finalUrl };
  }
  return { kind: "page", html: decode(bytes, response.headers.get("x-charset")), url: finalUrl };
}

export async function articleFromHtml(html: string, url: string): Promise<ExtractedDocument> {
  const { Readability } = await import("@mozilla/readability");
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Resolve relative links and images against the page itself.
  const base = doc.createElement("base");
  base.href = url;
  doc.head.prepend(base);

  const host = new URL(url).hostname.replace(/^www\./, "");
  const meta = (name: string) =>
    doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute("content")?.trim() || undefined;

  const article = new Readability(doc.cloneNode(true) as Document, { charThreshold: 300 }).parse();
  let blocks = article?.content ? htmlToBlocks(article.content) : [];
  if (blocks.length === 0) blocks = htmlToBlocks(html);
  if (blocks.length === 0) {
    throw new Error("No article text was found on that page. It may need a sign-in, or be built entirely in script.");
  }

  const title = (article?.title || meta("og:title") || doc.title || host).trim();
  // Readability sometimes repeats the headline as the first paragraph.
  if (blocks[0] && blocks[0].text.trim() === title) blocks = blocks.slice(1);
  blocks = [{ id: uid("title"), kind: "title", text: title }, ...blocks];

  const chapters = buildChapters(blocks);
  const text = normalizeWhitespace(blocks.map((b) => b.text).join("\n\n"));
  const author = article?.byline?.replace(/^by\s+/i, "").trim() || meta("author") || article?.siteName || host;

  return {
    id: uid("doc"),
    name: title,
    format: "html",
    size: html.length,
    method: "text",
    usedOcr: false,
    blocks,
    chapters,
    text,
    wordCount: countWords(text),
    characterCount: text.length,
    createdAt: Date.now(),
    warnings: [],
    metadata: { title, author: author.slice(0, 120) },
  };
}
