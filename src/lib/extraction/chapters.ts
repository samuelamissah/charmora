import { countWords } from "./segment";
import { slugify, uid } from "@/lib/utils";
import type {
  BlockKind,
  DocumentBlock,
  DocumentChapter,
} from "@/lib/types";

/**
 * Converts a flat list of blocks into chapters.
 *
 * Formats give us different signals:
 *  - PDF / PPTX supply page numbers → one chapter per page (or per detected title).
 *  - DOCX / EPUB / HTML / MD supply heading blocks → chapters follow headings.
 *  - Plain text falls back to a chunked "Part N" split so large files stay browsable.
 */
export function buildChapters(blocks: DocumentBlock[]): DocumentChapter[] {
  if (blocks.length === 0) return [];

  const hasHeadings = blocks.some((b) => b.kind === "heading" || b.kind === "title");
  const paged = blocks.some((b) => typeof b.page === "number");

  if (hasHeadings) return chaptersFromHeadings(blocks);
  if (paged) return chaptersFromPages(blocks);
  return chaptersBySize(blocks);
}

function finalize(
  blocks: DocumentBlock[],
  groups: { title: string; start: number }[],
  page?: number,
): DocumentChapter[] {
  return groups.map((group, i) => {
    const end = i + 1 < groups.length ? groups[i + 1].start - 1 : blocks.length - 1;
    const slice = blocks.slice(group.start, end + 1);
    const wordCount = slice.reduce((sum, b) => sum + countWords(b.text), 0);
    return {
      id: uid("ch"),
      title: group.title,
      startBlock: group.start,
      endBlock: end,
      wordCount,
      page,
    };
  });
}

function chaptersFromHeadings(blocks: DocumentBlock[]): DocumentChapter[] {
  const groups: { title: string; start: number }[] = [];
  let seenHeading = false;
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (block.kind === "heading" || block.kind === "title") {
      groups.push({ title: block.text.slice(0, 120) || `Section ${groups.length + 1}`, start: i });
      seenHeading = true;
    }
  }
  if (!seenHeading || groups.length === 0) return chaptersBySize(blocks);
  if (groups[0].start !== 0) {
    const preamble = blocks.slice(0, groups[0].start).reduce((s, b) => s + countWords(b.text), 0);
    if (preamble > 40) {
      groups.unshift({ title: "Front matter", start: 0 });
    } else {
      groups[0].start = 0;
    }
  }
  return finalize(blocks, groups);
}

function chaptersFromPages(blocks: DocumentBlock[]): DocumentChapter[] {
  const groups: { title: string; start: number; page: number }[] = [];
  let currentPage = -1;
  for (let i = 0; i < blocks.length; i += 1) {
    const page = blocks[i].page ?? 1;
    if (page !== currentPage) {
      currentPage = page;
      const titleBlock = blocks[i];
      const title =
        (titleBlock.kind === "heading" || titleBlock.kind === "title") && titleBlock.text
          ? shorten(titleBlock.text)
          : `Page ${page}`;
      groups.push({ title, start: i, page });
    }
  }
  const chapters = finalize(
    blocks,
    groups.map((g) => ({ title: g.title, start: g.start })),
  );
  return chapters.map((c, i) => ({ ...c, page: groups[i].page }));
}

function chaptersBySize(blocks: DocumentBlock[], blocksPerChapter = 24): DocumentChapter[] {
  const groups: { title: string; start: number }[] = [];
  for (let i = 0; i < blocks.length; i += blocksPerChapter) {
    groups.push({ title: `Part ${groups.length + 1}`, start: i });
  }
  return finalize(blocks, groups);
}

export function makeBlock(
  text: string,
  kind: BlockKind = "paragraph",
  extra: Partial<DocumentBlock> = {},
): DocumentBlock | null {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  return {
    id: uid(kind),
    kind,
    text: trimmed,
    ...extra,
  };
}

export function blockIdFor(text: string): string {
  return `${slugify(text).slice(0, 24) || "blk"}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Slice a document down to a set of chapters, re-indexing both the block list
 * and the chapter ranges so the speech pipeline sees a self-consistent view.
 */
export function selectChapters(
  blocks: DocumentBlock[],
  chapters: DocumentChapter[],
  selectedIds: Set<string>,
): { blocks: DocumentBlock[]; chapters: DocumentChapter[] } {
  const selected = chapters.filter((c) => selectedIds.has(c.id));
  if (selected.length === 0) return { blocks: [], chapters: [] };
  if (selected.length === chapters.length) return { blocks, chapters };

  const outBlocks: DocumentBlock[] = [];
  const outChapters: DocumentChapter[] = [];
  for (const chapter of selected) {
    const start = outBlocks.length;
    const slice = blocks.slice(chapter.startBlock, chapter.endBlock + 1);
    outBlocks.push(...slice);
    outChapters.push({
      ...chapter,
      startBlock: start,
      endBlock: outBlocks.length - 1,
    });
  }
  return { blocks: outBlocks, chapters: outChapters };
}


function shorten(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 90 ? `${t.slice(0, 87)}...` : t;
}
