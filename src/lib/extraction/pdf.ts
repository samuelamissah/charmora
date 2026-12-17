/**
 * PDF extraction with pdf.js.
 *
 * Strategy:
 *  1. Fast path — read the embedded text layer, rebuilding paragraphs from the
 *     positioned text items.
 *  2. If the document has (almost) no text layer it is a scanned PDF, so we
 *     render each page to a canvas and run OCR on it. Progress is streamed so
 *     the UI can show exactly which page is being processed.
 *
 * The worker file is copied into /public by `scripts/copy-assets.mjs`.
 */
import type { PDFPageProxy } from "pdfjs-dist";
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";
import { normalizeWhitespace } from "./segment";
import { ocrImage } from "./ocr";
import { canvasToCover } from "./cover";

export interface PdfProgress {
  (info: { page: number; total: number; phase: "text" | "ocr"; progress: number }): void;
}

export interface PdfResult {
  blocks: DocumentBlock[];
  pageCount: number;
  usedOcr: boolean;
  warnings: string[];
  metadata: { title?: string; author?: string; cover?: string };
}

const OCR_TEXT_THRESHOLD = 12; // chars per page below which we assume a scan

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }
  return pdfjs;
}

function groupItemsIntoBlocks(
  items: { str: string; transform: number[]; height: number }[],
  page: number,
): DocumentBlock[] {
  if (items.length === 0) return [];

  const lines: { text: string; y: number; height: number }[] = [];
  for (const item of items) {
    const text = item.str;
    if (!text || !text.trim()) continue;
    const y = Math.round(item.transform[5]);
    const height = Math.abs(item.height) || 10;
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - y) <= Math.max(2, height * 0.5)) {
      last.text += /[A-Za-z0-9]$/.test(last.text) && /^[A-Za-z0-9]/.test(text) ? ` ${text}` : text;
      last.height = Math.max(last.height, height);
    } else {
      lines.push({ text, y, height });
    }
  }

  const blocks: DocumentBlock[] = [];
  let paragraph = "";
  let sizes: number[] = [];

  const flush = () => {
    const merged = paragraph.replace(/\s+/g, " ").trim();
    if (merged.length < 2) {
      paragraph = "";
      sizes = [];
      return;
    }
    const avgSize = sizes.reduce((a, b) => a + b, 0) / Math.max(1, sizes.length);
    const kind: BlockKind = avgSize >= 16 ? "heading" : "paragraph";
    const block = makeBlock(merged, kind, { page, level: kind === "heading" ? 2 : undefined });
    if (block) blocks.push(block);
    paragraph = "";
    sizes = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1];
    paragraph += (paragraph ? " " : "") + line.text;
    sizes.push(line.height);
    const gap = next ? Math.abs(next.y - line.y) : 0;
    const isHeadingLike = /^[A-Z0-9][^.!?]{0,80}$/.test(line.text.trim()) && line.height >= 15;
    const bigGap = next && gap > line.height * 1.8;
    if (bigGap || isHeadingLike) flush();
  }
  flush();
  return blocks;
}

export async function extractPdf(
  data: ArrayBuffer,
  options: { ocr?: boolean; ocrLang?: string; onProgress?: PdfProgress } = {},
): Promise<PdfResult> {
  const { ocr = true, ocrLang = "eng", onProgress } = options;
  const pdfjs = await loadPdfjs();

  const doc = await pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false }).promise;
  const pageCount = doc.numPages;
  const warnings: string[] = [];

  // Probe the first few pages to decide if OCR is required.
  const probePages = Math.min(pageCount, 5);
  let probeChars = 0;
  for (let p = 1; p <= probePages; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    probeChars += content.items.reduce((sum, it) => sum + ("str" in it ? it.str.length : 0), 0);
  }
  const charsPerPage = probeChars / probePages;
  const needsOcr = ocr && probeChars > 0 ? charsPerPage < OCR_TEXT_THRESHOLD : probeChars === 0 && ocr;

  if (needsOcr && !ocr) {
    warnings.push("This PDF appears to be scanned. Enable OCR to extract its text.");
  }

  const blocks: DocumentBlock[] = [];
  let usedOcr = false;

  for (let p = 1; p <= pageCount; p += 1) {
    onProgress?.({ page: p, total: pageCount, phase: needsOcr ? "ocr" : "text", progress: p / pageCount });
    const page = await doc.getPage(p);

    if (!needsOcr) {
      const content = await page.getTextContent();
      const items = (
        content.items as unknown as Array<{ str?: string; transform?: number[]; height?: number }>
      )
        .filter((it) => typeof it.str === "string" && it.str.length > 0)
        .map((it) => ({
          str: it.str as string,
          transform: it.transform ?? [1, 0, 0, 1, 0, 0],
          height: it.height ?? 10,
        }));
      const pageBlocks = groupItemsIntoBlocks(items, p);
      if (pageBlocks.length === 0 && ocr) {
        // Mixed document: fall back to OCR for this empty page.
        const ocrBlocks = await ocrPage(page, ocrLang);
        if (ocrBlocks.length) usedOcr = true;
        blocks.push(...ocrBlocks);
      } else {
        blocks.push(...pageBlocks);
      }
    } else {
      const ocrBlocks = await ocrPage(page, ocrLang);
      usedOcr = true;
      if (ocrBlocks.length === 0) {
        warnings.push(`Page ${p}: no text could be recognized.`);
      }
      blocks.push(...ocrBlocks);
    }
    page.cleanup();
  }

  let title: string | undefined;
  let author: string | undefined;
  try {
    const meta = await doc.getMetadata();
    const info = meta.info as Record<string, unknown>;
    title = typeof info?.Title === "string" ? info.Title : undefined;
    author = typeof info?.Author === "string" ? info.Author : undefined;
  } catch {
    /* metadata optional */
  }

  const cover = await renderCover(doc).catch(() => undefined);
  await doc.destroy();

  return { blocks, pageCount, usedOcr, warnings, metadata: { title, author, cover } };

  async function ocrPage(page: PDFPageProxy, lang: string): Promise<DocumentBlock[]> {
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
    const text = await ocrImage(canvas, lang);
    return splitIntoBlocks(text, page.pageNumber);
  }
}

/** Renders page 1 small, to use as the document's cover. */
async function renderCover(doc: { getPage(n: number): Promise<PDFPageProxy> }): Promise<string | undefined> {
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(2, 420 / base.width) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
  page.cleanup();
  return canvasToCover(canvas);
}

function splitIntoBlocks(text: string, page: number): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  for (const paragraph of normalizeWhitespace(text).split(/\n\s*\n/)) {
    const merged = paragraph.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
    if (merged.length < 2) continue;
    const isHeading = merged.length < 70 && !/[.!?]$/.test(merged) && /^[A-Z0-9]/.test(merged);
    const block = makeBlock(merged, (isHeading ? "heading" : "paragraph") as BlockKind, { page });
    if (block) blocks.push(block);
  }
  return blocks;
}
