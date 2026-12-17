import { uid } from "@/lib/utils";
import type {
  DocumentBlock,
  DocumentChapter,
  SpeechSegment,
} from "@/lib/types";

/**
 * Sentence segmentation tuned for speech synthesis.
 *
 * We intentionally avoid heavy NLP dependencies: a robust rule-based splitter
 * handles the common cases (abbreviations, decimals, ellipses, CJK punctuation)
 * and keeps the units short enough for low-latency local TTS.
 */

const ABBREVIATIONS = new Set([
  "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e",
  "inc", "ltd", "co", "corp", "dept", "fig", "no", "vol", "pp", "al", "ed",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "a.m", "p.m", "u.s", "u.k", "gen", "col", "capt", "lt", "sgt", "rev", "hon",
]);

const CJK_PUNCT = /[。！？；]/;

/** Hard cap so a single TTS request never explodes memory. */
/** Shorter sentences mean the first audio arrives sooner (and fits Groq's TTS limit). */
const MAX_SEGMENT_CHARS = 200;
const MIN_SEGMENT_CHARS = 2;

export function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00A0\u2007\u202F]/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, " - ")
    .replace(/\u2026/g, "...")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isCjk(char: string): boolean {
  const code = char.charCodeAt(0);
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0xac00 && code <= 0xd7af)
  );
}

function previousWord(buffer: string): string {
  const match = buffer.match(/([A-Za-z.]+)\.?$/);
  return match ? match[1].toLowerCase().replace(/\.$/, "") : "";
}

/**
 * Split a paragraph into speakable sentences.
 */
export function splitSentences(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];

  const sentences: string[] = [];
  let buffer = "";

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    buffer += char;

    const isCjkBreak = CJK_PUNCT.test(char);

    let isLatinBreak = false;
    if (char === "." || char === "!" || char === "?" || char === ";") {
      const next = clean[i + 1];
      const prev = clean[i - 1];
      const word = previousWord(buffer.slice(0, -1));

      const isAbbrev = char === "." && ABBREVIATIONS.has(word);
      const isDecimal = char === "." && /\d/.test(prev ?? "") && /\d/.test(next ?? "");
      const isInitial = char === "." && /(^|\s)[A-Za-z]$/.test(buffer.slice(0, -1));
      const nextIsLower = !!next && /[a-z]/.test(next);
      const followedByQuoteOrParen = !!next && /["')\]]/.test(next);

      isLatinBreak =
        !isAbbrev &&
        !isDecimal &&
        !isInitial &&
        (!nextIsLower || followedByQuoteOrParen) &&
        (next === undefined || /\s/.test(next) || /["'“)\]]/.test(next));
    }

    if (isCjkBreak || isLatinBreak) {
      // Absorb closing quotes / brackets that belong to the sentence.
      while (i + 1 < clean.length && /["'”’)\]]/.test(clean[i + 1])) {
        buffer += clean[i + 1];
        i += 1;
      }
      if (buffer.trim().length >= MIN_SEGMENT_CHARS) sentences.push(buffer.trim());
      buffer = "";
    }
  }

  if (buffer.trim().length >= MIN_SEGMENT_CHARS) sentences.push(buffer.trim());

  // Break up any runaway sentences (e.g. no punctuation at all).
  const result: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= MAX_SEGMENT_CHARS) {
      result.push(sentence);
      continue;
    }
    result.push(...chunkLongSentence(sentence, MAX_SEGMENT_CHARS));
  }
  return result;
}

function chunkLongSentence(sentence: string, max: number): string[] {
  const clauses = sentence.split(/(?<=[,;:])\s+/);
  const out: string[] = [];
  let current = "";
  for (const clause of clauses) {
    if (!current) {
      current = clause;
    } else if ((current + " " + clause).length <= max) {
      current += " " + clause;
    } else {
      out.push(current);
      current = clause;
    }
    while (current.length > max) {
      const slice = current.slice(0, max);
      const cut = slice.lastIndexOf(" ");
      const idx = cut > max * 0.5 ? cut : max;
      out.push(current.slice(0, idx).trim());
      current = current.slice(idx).trim();
    }
  }
  if (current.trim()) out.push(current.trim());
  return out.filter((s) => s.length >= MIN_SEGMENT_CHARS);
}

/**
 * Flatten blocks into synthesis segments while preserving block + chapter order.
 */
export function buildSegments(
  blocks: DocumentBlock[],
  chapters: DocumentChapter[],
): SpeechSegment[] {
  const chapterForBlock = new Map<string, string>();
  for (const chapter of chapters) {
    for (let i = chapter.startBlock; i <= chapter.endBlock; i += 1) {
      const block = blocks[i];
      if (block) chapterForBlock.set(block.id, chapter.id);
    }
  }

  const segments: SpeechSegment[] = [];
  let index = 0;

  for (const block of blocks) {
    const sentences = splitSentences(block.text);
    let cursor = 0;
    for (const sentence of sentences) {
      const offset = block.text.indexOf(sentence, cursor);
      const safeOffset = offset >= 0 ? offset : cursor;
      cursor = safeOffset + sentence.length;
      segments.push({
        id: uid("seg"),
        blockId: block.id,
        chapterId: chapterForBlock.get(block.id) ?? chapters[0]?.id ?? "root",
        text: sentence,
        offset: safeOffset,
        index,
      });
      index += 1;
    }
  }

  return segments;
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
}
