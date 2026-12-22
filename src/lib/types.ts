/**
 * Shared domain types for Charmora.
 *
 * The app is 100% client-side: documents never leave the device. Everything
 * below is designed around streaming large documents through the extraction
 * and synthesis pipeline without ever buffering an unbounded amount of data.
 */

export type DocumentFormat =
  | "pdf"
  | "docx"
  | "doc"
  | "txt"
  | "md"
  | "epub"
  | "pptx"
  | "html"
  | "rtf"
  | "unknown";

export type ExtractionMethod = "text" | "ocr" | "hybrid" | "pasted";

export interface DocumentChapter {
  id: string;
  title: string;
  /** Index of the first and last (inclusive) top-level block in `blocks`. */
  startBlock: number;
  endBlock: number;
  wordCount: number;
  /** Optional leading page number for paged formats (PDF/PPTX). */
  page?: number;
}

export type BlockKind = "title" | "subtitle" | "heading" | "paragraph" | "list" | "quote" | "caption";

export interface DocumentBlock {
  id: string;
  kind: BlockKind;
  text: string;
  /** 1-based page number for paged formats. */
  page?: number;
  /** Heading level when kind === "heading". */
  level?: number;
}

export interface ExtractedDocument {
  id: string;
  name: string;
  format: DocumentFormat;
  size: number;
  method: ExtractionMethod;
  /** True when OCR was required because no text layer was found. */
  usedOcr: boolean;
  blocks: DocumentBlock[];
  chapters: DocumentChapter[];
  /** Plain text of the whole document (normalized). */
  text: string;
  wordCount: number;
  characterCount: number;
  createdAt: number;
  /** Non-fatal problems surfaced to the user (e.g. skipped font). */
  warnings: string[];
  metadata: {
    title?: string;
    author?: string;
    pageCount?: number;
    /** Small JPEG data URL: the first PDF page or the EPUB's cover image. */
    cover?: string;
  };
}

/** A single synthesis-ready unit — usually a sentence, merged into paragraphs. */
export interface SpeechSegment {
  id: string;
  blockId: string;
  chapterId: string;
  text: string;
  /** Character offset inside the parent block, used for highlighting. */
  offset: number;
  index: number;
}

export interface ProgressStage {
  stage: "extract" | "segment" | "synthesize" | "encode" | "done" | "error";
  message: string;
  /** 0..1 */
  progress: number;
  detail?: string;
}

export type TtsEngineId = "kokoro" | "webspeech" | "groq";

export interface VoiceOption {
  id: string;
  name: string;
  engine: TtsEngineId;
  lang: string;
  langLabel: string;
  accent: string;
  gender: "female" | "male" | "neutral";
  quality: "high" | "medium" | "standard";
  /** Optional preview line shown in the picker. */
  sample?: string;
}

export interface SynthesisSettings {
  engine: TtsEngineId;
  voiceId: string;
  /** 0.5 – 2.0 */
  speed: number;
  /** 0.5 – 1.5 (pitch shifting is applied post-synthesis where supported) */
  pitch: number;
  /** 0 – 0.5 seconds of silence appended between segments */
  gap: number;
  /** A second voice (same engine) for speech inside quotation marks; empty = off. */
  dialogueVoiceId?: string;
}

export type AmbientSound = "rain" | "fire" | "waves" | "noise" | "piano" | "pads" | "own";

export interface GeneratedChunk {
  segmentId: string;
  index: number;
  /** Raw mono PCM samples, normalized to -1..1 */
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export interface ExportFormat {
  id: "wav" | "mp3";
  label: string;
  mime: string;
  extension: string;
  description: string;
}

export interface HistoryItem {
  id: string;
  documentId: string;
  documentName: string;
  format: DocumentFormat;
  exportFormat: "wav" | "mp3" | "epub";
  voiceId: string;
  voiceName: string;
  size: number;
  duration: number;
  createdAt: number;
  /** Object URL is ephemeral; we keep the blob in memory only if small. */
  objectUrl?: string;
}

export interface ReadingProgress {
  documentId: string;
  documentName: string;
  segmentIndex: number;
  chapterId: string;
  updatedAt: number;
  /** 0..1 completion estimate. */
  ratio: number;
  cover?: string;
  format?: DocumentFormat;
}

/** A saved spot in a document. Anchored to the paragraph, so it survives chapter re-selection. */
export interface Bookmark {
  id: string;
  documentId: string;
  blockId: string;
  /** Character offset of the sentence inside its paragraph. */
  offset: number;
  chapterId: string;
  /** The bookmarked sentence, for the list. */
  text: string;
  createdAt: number;
}
