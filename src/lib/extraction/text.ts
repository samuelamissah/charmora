/**
 * Plain-text, Markdown, HTML and RTF extraction.
 *
 * Everything here is lossless in ordering and never truncates input — long
 * documents simply produce more blocks.
 */
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";
import { htmlToBlocks } from "./docx";
import { normalizeWhitespace } from "./segment";

export interface TextResult {
  blocks: DocumentBlock[];
  warnings: string[];
  metadata: { title?: string; author?: string };
}

/** TXT: split on blank lines, promote ALL-CAPS short lines to headings. */
export function extractTxt(text: string): TextResult {
  const blocks: DocumentBlock[] = [];
  const normalized = normalizeWhitespace(text);
  const paragraphs = normalized.split(/\n\s*\n/);

  for (const raw of paragraphs) {
    const paragraph = raw.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
    if (paragraph.length < 2) continue;
    const isHeading =
      paragraph.length <= 80 &&
      !/[.!?,;:]$/.test(paragraph) &&
      (paragraph === paragraph.toUpperCase() || /^(chapter|part|section)\b/i.test(paragraph));
    const block = makeBlock(paragraph, (isHeading ? "heading" : "paragraph") as BlockKind, {
      level: isHeading ? 2 : undefined,
    });
    if (block) blocks.push(block);
  }
  return { blocks, warnings: [], metadata: {} };
}

/** Markdown: render with marked then reuse the HTML walker. */
export async function extractMarkdown(text: string): Promise<TextResult> {
  const { marked } = await import("marked");
  const html = await marked.parse(text, { gfm: true, breaks: false });
  const blocks = htmlToBlocks(html);
  if (blocks.length === 0) return extractTxt(text);
  return { blocks, warnings: [], metadata: {} };
}

/** HTML: strip chrome, keep the article body. */
export async function extractHtml(text: string): Promise<TextResult> {
  const blocks = htmlToBlocks(text);
  const metadata: { title?: string } = {};
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(text, "text/html");
    metadata.title = doc.querySelector("title")?.textContent?.trim() || undefined;
  }
  return { blocks, warnings: [], metadata };
}

/**
 * RTF: minimal but correct-enough parser.
 *
 * Handles \par / \line as paragraph breaks, strips control words, decodes
 * hex-escaped characters (\'xx) and \uN unicode escapes, and drops groups.
 */
export function extractRtf(input: string): TextResult {
  let text = input.replace(/\r\n?/g, "\n");
  // Ignore font/colour tables and embedded objects quickly.
  text = text.replace(/\\\*\\[a-z]+[\s\S]*?(?=\\|})/g, "");

  const out: string[] = [];
  let i = 0;
  let depth = 0;
  let skipGroup = 0;

  while (i < text.length) {
    const char = text[i];
    if (char === "\\") {
      const rest = text.slice(i);
      const word = rest.match(/^\\([a-z]+)(-?\d+)? ?/i);
      const symbol = rest.match(/^\\([^a-z])/i);
      if (word) {
        const [, keyword, param] = word;
        if (keyword === "par" || keyword === "line" || keyword === "sect") out.push("\n");
        else if (keyword === "u" && param) out.push(String.fromCharCode(Number(param) < 0 ? Number(param) + 65536 : Number(param)));
        i += word[0].length;
        continue;
      }
      if (symbol) {
        const ch = symbol[1];
        if ("{}\\".includes(ch)) out.push(ch);
        i += symbol[0].length;
        continue;
      }
      const hex = rest.match(/^\\'([0-9a-f]{2})/i);
      if (hex) {
        out.push(String.fromCharCode(parseInt(hex[1], 16)));
        i += hex[0].length;
        continue;
      }
      const star = rest.match(/^\\\*/);
      if (star) {
        skipGroup = depth;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (char === "{") {
      depth += 1;
      i += 1;
      continue;
    }
    if (char === "}") {
      if (skipGroup && depth <= skipGroup) skipGroup = 0;
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }
    if (!skipGroup) out.push(char);
    i += 1;
  }

  const result = extractTxt(out.join(""));
  return { ...result, warnings: [] };
}

/**
 * Legacy .doc (OLE2 / Word 97-2003 binary).
 *
 * There is no reliable pure-JS parser for the old binary format, so we do a
 * best-effort printable-text scrape and clearly warn the user. We also sniff
 * the magic bytes first: RTF and zip (docx) files mislabelled as .doc are
 * routed to the correct extractor by the dispatcher.
 */
export function extractLegacyDoc(data: ArrayBuffer): TextResult {
  const bytes = new Uint8Array(data);
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);

  const warnings: string[] = [
    "Legacy .doc is a binary format with no reliable browser parser. Text was recovered best-effort — for perfect fidelity please re-save as .docx or .pdf.",
  ];

  // Keep runs of printable characters; treat control chars as separators.
  const cleaned = raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]+/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[^\x20-\x7E\u00A0-\uFFFF]+/g, " ").trim())
    .filter((line) => line.length > 3 && /[A-Za-z\u4e00-\u9fff]/.test(line));

  const text = cleaned.join("\n\n");
  const result = extractTxt(text);
  return { ...result, warnings: [...warnings, ...result.warnings] };
}

/** Detect the real container format from magic bytes. */
export function sniffFormat(data: ArrayBuffer, fallback: string): string {
  const bytes = new Uint8Array(data.slice(0, 8));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (hex.startsWith("25504446")) return "pdf"; // %PDF
  if (hex.startsWith("504b0304")) return "zip"; // docx/pptx/epub
  if (hex.startsWith("d0cf11e0")) return "doc"; // OLE2
  if (hex.startsWith("7b5c7274")) return "rtf"; // {\rt
  return fallback;
}
