/**
 * PPTX extraction using JSZip + the OOXML drawing schema.
 *
 * We read ppt/slides/slideN.xml in numeric order and pull every <a:t> text run.
 * Slides become pages so the chapter list mirrors the deck.
 */
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";

export interface PptxProgress {
  (info: { slide: number; total: number; progress: number }): void;
}

export interface PptxResult {
  blocks: DocumentBlock[];
  warnings: string[];
  slideCount: number;
  metadata: { title?: string; author?: string };
}

export async function extractPptx(
  data: ArrayBuffer,
  onProgress?: PptxProgress,
): Promise<PptxResult> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(data);
  const warnings: string[] = [];

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => slideNumber(a) - slideNumber(b));

  const blocks: DocumentBlock[] = [];

  for (let i = 0; i < slideFiles.length; i += 1) {
    const file = slideFiles[i];
    const slideNo = slideNumber(file);
    onProgress?.({ slide: i + 1, total: slideFiles.length, progress: (i + 1) / slideFiles.length });

    const xml = await zip.file(file)?.async("string");
    if (!xml) continue;
    const runs = extractTexts(xml);
    if (runs.length === 0) continue;

    const [title, ...rest] = runs;
    const titleBlock = makeBlock(title, "title" as BlockKind, { page: slideNo, level: 1 });
    if (titleBlock) blocks.push(titleBlock);
    for (const run of rest) {
      const block = makeBlock(run, "paragraph", { page: slideNo });
      if (block) blocks.push(block);
    }
  }

  let title: string | undefined;
  try {
    const core = await zip.file("docProps/core.xml")?.async("string");
    if (core) title = firstMatch(core, /<dc:title>([\s\S]*?)<\/dc:title>/);
  } catch {
    /* ignore */
  }

  if (slideFiles.length === 0) warnings.push("No slides found in this presentation.");

  return { blocks, warnings, slideCount: slideFiles.length, metadata: { title } };
}

function slideNumber(path: string): number {
  const match = path.match(/slide(\d+)\.xml$/);
  return match ? Number(match[1]) : 0;
}

/** Pull text runs in document order, grouping per paragraph (<a:p>). */
function extractTexts(xml: string): string[] {
  const paragraphs = xml.split(/<a:p[ >]/).slice(1);
  const result: string[] = [];
  for (const paragraph of paragraphs) {
    const texts = [...paragraph.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]));
    const joined = texts.join(" ").replace(/\s+/g, " ").trim();
    if (joined) result.push(joined);
  }
  if (result.length === 0) {
    const texts = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]));
    const joined = texts.join(" ").replace(/\s+/g, " ").trim();
    if (joined) result.push(joined);
  }
  return result;
}

function firstMatch(xml: string, re: RegExp): string | undefined {
  const m = xml.match(re);
  return m ? decodeXml(m[1]) : undefined;
}

function decodeXml(input: string): string {
  return input
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}
