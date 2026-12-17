/**
 * OCR support via Tesseract.js.
 *
 * Tesseract.js runs entirely in the browser (wasm) and downloads its language
 * data from the public tessdata CDN — no API keys, no accounts, no usage fees.
 * Assets are cached by the browser after the first run.
 */
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";
import { normalizeWhitespace } from "./segment";

type TesseractWorker = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;

let workerPromise: Promise<TesseractWorker> | null = null;
let currentLang = "";

export interface OcrProgress {
  (status: string, progress: number): void;
}

async function getWorker(lang: string, onProgress?: OcrProgress): Promise<TesseractWorker> {
  if (workerPromise && currentLang === lang) return workerPromise;

  if (workerPromise) {
    try {
      const existing = await workerPromise;
      await existing.terminate();
    } catch {
      /* ignore */
    }
    workerPromise = null;
  }

  currentLang = lang;
  workerPromise = (async () => {
    const { createWorker } = await import("tesseract.js");
    // auto-download of trained data is enabled by default (free, cached).
    return createWorker(lang, 1, {
      logger: (m: { status: string; progress: number }) => {
        onProgress?.(m.status, m.progress ?? 0);
      },
    });
  })();
  return workerPromise;
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerPromise) {
    try {
      const w = await workerPromise;
      await w.terminate();
    } catch {
      /* ignore */
    }
    workerPromise = null;
    currentLang = "";
  }
}

/** OCR a single canvas/image and return cleaned text. */
export async function ocrImage(
  image: HTMLCanvasElement | Blob | string,
  lang = "eng",
  onProgress?: OcrProgress,
): Promise<string> {
  const worker = await getWorker(lang, onProgress);
  const { data } = await worker.recognize(image as never);
  return normalizeWhitespace(data.text ?? "");
}

/**
 * OCR an image into blocks, keeping blank-line separated paragraphs.
 */
export async function ocrImageToBlocks(
  image: HTMLCanvasElement | Blob | string,
  lang = "eng",
  page?: number,
  onProgress?: OcrProgress,
): Promise<DocumentBlock[]> {
  const text = await ocrImage(image, lang, onProgress);
  return textToBlocks(text, page);
}

export function textToBlocks(text: string, page?: number): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  const paragraphs = normalizeWhitespace(text).split(/\n\s*\n/);
  for (const paragraph of paragraphs) {
    const merged = paragraph.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
    if (merged.length < 2) continue;
    const block = makeBlock(merged, "paragraph" as BlockKind, { page });
    if (block) blocks.push(block);
  }
  return blocks;
}
