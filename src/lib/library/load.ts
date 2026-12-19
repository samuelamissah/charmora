/**
 * Turns a library JSON file into an ExtractedDocument.
 * Ids are stable (derived from the slug and position), so the saved place,
 * bookmarks and chapter selection survive reopening the book.
 */
import type { DocumentBlock, DocumentChapter, ExtractedDocument } from "@/lib/types";
import { countWords } from "@/lib/extraction/segment";
import { LIBRARY_ID_PREFIX } from "./catalog";

interface LibraryFile {
  slug: string;
  title: string;
  author: string;
  chapters: { title: string; paragraphs: string[] }[];
}

export async function loadLibraryBook(slug: string, signal?: AbortSignal): Promise<ExtractedDocument> {
  const response = await fetch(`/library/${encodeURIComponent(slug)}.json`, { signal });
  if (!response.ok) throw new Error("That book couldn't be loaded. Check your connection and try again.");
  const data = (await response.json()) as LibraryFile;

  const blocks: DocumentBlock[] = [];
  const chapters: DocumentChapter[] = [];
  data.chapters.forEach((chapter, c) => {
    const startBlock = blocks.length;
    blocks.push({ id: `${slug}-c${c}-h`, kind: "heading", level: 2, text: chapter.title });
    chapter.paragraphs.forEach((text, p) => blocks.push({ id: `${slug}-c${c}-p${p}`, kind: "paragraph", text }));
    chapters.push({
      id: `${slug}-c${c}`,
      title: chapter.title,
      startBlock,
      endBlock: blocks.length - 1,
      wordCount: chapter.paragraphs.reduce((n, t) => n + countWords(t), 0),
    });
  });

  const text = blocks.map((b) => b.text).join("\n\n");
  return {
    id: `${LIBRARY_ID_PREFIX}${slug}`,
    name: data.title,
    format: "epub",
    size: text.length,
    method: "text",
    usedOcr: false,
    blocks,
    chapters,
    text,
    wordCount: countWords(text),
    characterCount: text.length,
    createdAt: Date.now(),
    warnings: [],
    metadata: { title: data.title, author: data.author },
  };
}
