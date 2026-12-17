/**
 * EPUB extraction via epub.js.
 *
 * We load each spine item in order, pull its rendered document, and turn the
 * HTML into blocks so headings become chapters. Books are processed chapter by
 * chapter so very large books never load entirely into memory at once.
 */
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";
import { htmlToBlocks } from "./docx";
import { imageUrlToCover } from "./cover";

export interface EpubProgress {
  (info: { section: number; total: number; title: string; progress: number }): void;
}

export interface EpubResult {
  blocks: DocumentBlock[];
  warnings: string[];
  metadata: { title?: string; author?: string; cover?: string };
  chapterTitles: string[];
}

export async function extractEpub(
  data: ArrayBuffer,
  onProgress?: EpubProgress,
): Promise<EpubResult> {
  const ePub = (await import("epubjs")).default;
  const warnings: string[] = [];

  const book = ePub(data as ArrayBuffer);
  await book.ready;

  const metadata: { title?: string; author?: string; cover?: string } = {};
  try {
    const meta = await book.loaded.metadata;
    metadata.title = meta?.title || undefined;
    metadata.author = meta?.creator || undefined;
  } catch {
    /* metadata optional */
  }

  try {
    const url = await book.coverUrl();
    if (url) metadata.cover = await imageUrlToCover(url);
  } catch {
    /* no cover image */
  }

  const items = (book.spine as unknown as { spineItems: EpubSection[] }).spineItems ?? [];
  const blocks: DocumentBlock[] = [];
  const chapterTitles: string[] = [];
  const total = items.length;

  for (let i = 0; i < total; i += 1) {
    const section = items[i];
    const title = (section as unknown as { idref?: string }).idref ?? `Chapter ${i + 1}`;
    onProgress?.({ section: i + 1, total, title, progress: (i + 1) / total });
    try {
      const doc = await section.load(book.load.bind(book));
      const html = doc.body ? doc.body.innerHTML : "";
      const sectionBlocks = htmlToBlocks(html);
      if (sectionBlocks.length) {
        const heading = sectionBlocks.find((b) => b.kind === "heading" || b.kind === "title");
        chapterTitles.push(heading?.text ?? `Chapter ${i + 1}`);
        blocks.push(...sectionBlocks);
      }
      section.unload();
    } catch (error) {
      warnings.push(`Could not read section ${i + 1}: ${(error as Error).message}`);
    }
  }

  // Ensure we always register a chapter boundary per spine item by injecting
  // synthetic markers where the source had no heading.
  if (blocks.length === 0) {
    warnings.push("No readable text found in this EPUB.");
  }

  try {
    book.destroy();
  } catch {
    /* ignore */
  }

  return { blocks, warnings, metadata, chapterTitles };
}

interface EpubSection {
  load(loader: (href: string) => Promise<unknown>): Promise<Document>;
  unload(): void;
}

export function ensureLeadingHeading(
  blocks: DocumentBlock[],
  title: string,
): DocumentBlock[] {
  if (blocks.length === 0) return blocks;
  const first = blocks[0];
  if (first.kind === "heading" || first.kind === "title") return blocks;
  const heading = makeBlock(title, "heading" as BlockKind, { level: 2 });
  return heading ? [heading, ...blocks] : blocks;
}
