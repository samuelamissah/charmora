/**
 * Browser-side helpers for the /api/ai route (Groq).
 *
 * Long documents are split into small chunks and sent one at a time, so each
 * request fits the free tier's per-minute token budget. When Groq says "slow
 * down" (HTTP 429) we wait the suggested time and retry.
 */
import { countWords } from "@/lib/extraction/segment";
import { backoff, isNetworkError } from "@/lib/net";
import type { DocumentBlock, DocumentChapter, ExtractedDocument } from "@/lib/types";


export interface AiStatus {
  enabled: boolean;
  model?: string;
}

export interface AiProgress {
  done: number;
  total: number;
  /** Set while we are waiting out a rate limit. */
  waitingSeconds?: number;
}

const CLEANUP_CHUNK_CHARS = 3_500;
const CLEANUP_CHUNK_PARAGRAPHS = 40;
const SUMMARY_DIRECT_CHARS = 12_000;
const NOTES_CHUNK_CHARS = 9_000;
/** Beyond this the free tier would take too long; ask for fewer chapters. */
export const SUMMARY_MAX_CHARS = 400_000;
export const CLEANUP_MAX_CHARS = 600_000;

export async function getAiStatus(): Promise<AiStatus> {
  try {
    const response = await fetch("/api/ai", { cache: "no-store" });
    if (!response.ok) return { enabled: false };
    return (await response.json()) as AiStatus;
  } catch {
    return { enabled: false };
  }
}

async function post<T>(
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
  onWait: (seconds: number) => void,
): Promise<T> {
  let networkFailures = 0;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let response: Response;
    try {
      response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      // Connection dropped: wait for it to come back instead of failing the job.
      if (!isNetworkError(error) || networkFailures >= 20) throw error;
      networkFailures += 1;
      attempt -= 1;
      await backoff(networkFailures, signal);
      continue;
    }
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data as T;

    if (response.status === 429) {
      const seconds = Math.min(90, Math.max(2, Number(data.retryAfter) || 20));
      onWait(seconds);
      await sleep(seconds * 1000, signal);
      continue;
    }
    // A malformed model reply is worth one more try; anything else is final.
    if (response.status === 502 && attempt < 1) continue;
    throw Object.assign(new Error(data.error || `AI request failed (${response.status})`), {
      status: response.status,
    });
  }
  throw new Error("Groq kept rate-limiting the request. Try again in a minute.");
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/* ----------------------------- cleanup ----------------------------- */

function chunkIndices(blocks: DocumentBlock[], indices: number[]): number[][] {
  const chunks: number[][] = [];
  let current: number[] = [];
  let size = 0;
  for (const i of indices) {
    const length = blocks[i].text.length;
    if (current.length && (size + length > CLEANUP_CHUNK_CHARS || current.length >= CLEANUP_CHUNK_PARAGRAPHS)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(i);
    size += length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

/**
 * Returns a copy of the document with the chosen chapters' text repaired.
 * Block ids and chapter ids are kept, so highlighting and selection survive.
 */
export async function cleanupDocument(
  doc: ExtractedDocument,
  chapterIds: Set<string>,
  onProgress: (progress: AiProgress) => void,
  signal?: AbortSignal,
): Promise<{ document: ExtractedDocument; changed: number; skipped: number }> {
  const indices: number[] = [];
  for (const chapter of doc.chapters) {
    if (!chapterIds.has(chapter.id)) continue;
    for (let i = chapter.startBlock; i <= chapter.endBlock; i += 1) {
      // Very long blocks (rare) are left alone rather than split mid-sentence.
      if (doc.blocks[i]?.text.trim() && doc.blocks[i].text.length <= CLEANUP_CHUNK_CHARS) indices.push(i);
    }
  }
  const chunks = chunkIndices(doc.blocks, indices);
  const texts = doc.blocks.map((b) => b.text);
  let changed = 0;
  let skipped = 0;

  for (let c = 0; c < chunks.length; c += 1) {
    onProgress({ done: c, total: chunks.length });
    const chunk = chunks[c];
    const originals = chunk.map((i) => doc.blocks[i].text);
    let cleaned: string[];
    try {
      const result = await post<{ paragraphs: string[] }>(
        { task: "cleanup", paragraphs: originals },
        signal,
        (seconds) => onProgress({ done: c, total: chunks.length, waitingSeconds: seconds }),
      );
      cleaned = result.paragraphs;
    } catch (error) {
      // Only a bad reply for this chunk is skippable; key, quota or network errors stop the run.
      const status = (error as { status?: number }).status;
      if (status !== 502 && status !== 413) throw error;
      skipped += chunk.length;
      continue;
    }

    chunk.forEach((blockIndex, k) => {
      const before = originals[k];
      const after = (cleaned[k] ?? "").replace(/\s+/g, " ").trim();
      const block = doc.blocks[blockIndex];
      const isHeading = block.kind === "heading" || block.kind === "title";
      // Guard against the model rewriting or dropping real content.
      if (after && after.length < before.length * 0.4) return;
      if (!after && (isHeading || before.length > 160)) return;
      if (after !== before) {
        texts[blockIndex] = after;
        changed += 1;
      }
    });
  }
  onProgress({ done: chunks.length, total: chunks.length });

  const blocks = doc.blocks.map((b, i) => (texts[i] === b.text ? b : { ...b, text: texts[i] }));
  return { document: rebuild(doc, blocks), changed, skipped };
}

function rebuild(doc: ExtractedDocument, blocks: DocumentBlock[]): ExtractedDocument {
  const chapters: DocumentChapter[] = doc.chapters.map((chapter) => ({
    ...chapter,
    wordCount: blocks
      .slice(chapter.startBlock, chapter.endBlock + 1)
      .reduce((sum, b) => sum + countWords(b.text), 0),
  }));
  const text = blocks
    .map((b) => b.text)
    .filter(Boolean)
    .join("\n\n");
  return {
    ...doc,
    blocks,
    chapters,
    text,
    wordCount: countWords(text),
    characterCount: text.length,
  };
}

/* ----------------------------- summary ----------------------------- */

export function textForChapters(doc: ExtractedDocument, chapterIds: Set<string>): string {
  const parts: string[] = [];
  for (const chapter of doc.chapters) {
    if (!chapterIds.has(chapter.id)) continue;
    for (let i = chapter.startBlock; i <= chapter.endBlock; i += 1) {
      const text = doc.blocks[i]?.text;
      if (text) parts.push(text);
    }
  }
  return parts.join("\n\n");
}

function splitText(text: string, size: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const paragraph of text.split(/\n\n/)) {
    if (current && current.length + paragraph.length + 2 > size) {
      out.push(current);
      current = "";
    }
    if (paragraph.length > size) {
      for (let i = 0; i < paragraph.length; i += size) out.push(paragraph.slice(i, i + size));
      continue;
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) out.push(current);
  return out;
}

/** Short texts are summarised in one call; long ones are noted per section first. */
export async function summarizeText(
  text: string,
  length: "short" | "detailed",
  onProgress: (progress: AiProgress) => void,
  signal?: AbortSignal,
): Promise<string> {
  if (text.length > SUMMARY_MAX_CHARS) {
    throw new Error("That's too much text for the free tier. Select fewer chapters and try again.");
  }

  let source = text;
  if (text.length > SUMMARY_DIRECT_CHARS) {
    const sections = splitText(text, NOTES_CHUNK_CHARS);
    const total = sections.length + 1;
    const notes: string[] = [];
    for (let i = 0; i < sections.length; i += 1) {
      onProgress({ done: i, total });
      const result = await post<{ text: string }>({ task: "notes", text: sections[i] }, signal, (s) =>
        onProgress({ done: i, total, waitingSeconds: s }),
      );
      notes.push(result.text);
    }
    source = notes.join("\n").slice(0, SUMMARY_DIRECT_CHARS);
    onProgress({ done: sections.length, total });
  } else {
    onProgress({ done: 0, total: 1 });
  }

  const result = await post<{ text: string }>({ task: "summary", text: source, length }, signal, (s) =>
    onProgress({ done: 0, total: 1, waitingSeconds: s }),
  );
  onProgress({ done: 1, total: 1 });
  return result.text;
}

/* ------------------------------ recap ------------------------------ */

/** A "Previously…" recap of the passage heard just before the listener stopped. */
export async function recapText(text: string, title: string, signal?: AbortSignal): Promise<string> {
  const result = await post<{ text: string }>({ task: "recap", text: text.slice(-9_000), title }, signal, () => undefined);
  return result.text;
}
