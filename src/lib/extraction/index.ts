/**
 * Extraction dispatcher — turns an uploaded File into an ExtractedDocument.
 *
 * Everything runs in the browser. Files are read with FileReader/arrayBuffer and
 * never uploaded anywhere.
 */
import type {
  DocumentBlock,
  DocumentFormat,
  ExtractedDocument,
  ExtractionMethod,
} from "@/lib/types";
import { uid } from "@/lib/utils";
import { buildChapters } from "./chapters";
import { buildSegments, countWords, normalizeWhitespace } from "./segment";
import { extractDocx } from "./docx";
import { extractEpub } from "./epub";
import { extractPdf } from "./pdf";
import { extractPptx } from "./pptx";
import { extractHtml, extractLegacyDoc, extractMarkdown, extractRtf, extractTxt, sniffFormat } from "./text";

export interface ExtractOptions {
  ocr?: boolean;
  ocrLang?: string;
  onProgress?: (info: { message: string; progress: number; detail?: string }) => void;
}

export const SUPPORTED_EXTENSIONS = [
  "pdf", "docx", "doc", "txt", "md", "markdown", "epub", "pptx", "html", "htm", "rtf",
] as const;

export function extensionOf(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

export function formatFromExtension(ext: string): DocumentFormat {
  switch (ext) {
    case "pdf":
      return "pdf";
    case "docx":
      return "docx";
    case "doc":
      return "doc";
    case "txt":
    case "text":
      return "txt";
    case "md":
    case "markdown":
      return "md";
    case "epub":
      return "epub";
    case "pptx":
      return "pptx";
    case "html":
    case "htm":
    case "xhtml":
      return "html";
    case "rtf":
      return "rtf";
    default:
      return "unknown";
  }
}

export function isSupportedFile(file: File): boolean {
  const ext = extensionOf(file.name);
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) return true;
  return ["text/plain", "text/markdown", "text/html", "application/pdf"].includes(file.type);
}

export async function extractDocument(
  file: File,
  options: ExtractOptions = {},
): Promise<ExtractedDocument> {
  const { ocr = true, ocrLang = "eng", onProgress } = options;
  const ext = extensionOf(file.name);
  let format = formatFromExtension(ext);
  const warnings: string[] = [];
  let blocks: DocumentBlock[] = [];
  let method: ExtractionMethod = "text";
  let usedOcr = false;
  let metadata: ExtractedDocument["metadata"] = {};
  let pageCount: number | undefined;

  const report = (message: string, progress: number, detail?: string) =>
    onProgress?.({ message, progress, detail });

  report(`Reading ${file.name}`, 0.02);
  const buffer = await file.arrayBuffer();
  const sniffed = sniffFormat(buffer, format);

  // Re-route mislabelled files (e.g. .doc that's really docx/rtf/pdf).
  if (format === "doc" && sniffed !== "doc") {
    if (sniffed === "rtf") format = "rtf";
    else if (sniffed === "zip") format = "docx";
    else if (sniffed === "pdf") format = "pdf";
  }

  switch (format) {
    case "pdf": {
      report("Extracting PDF text", 0.1);
      const result = await extractPdf(buffer, {
        ocr,
        ocrLang,
        onProgress: (info) =>
          report(
            info.phase === "ocr" ? "Running OCR on page" : "Reading page",
            0.1 + (info.page / info.total) * 0.6,
            `${info.page} / ${info.total}`,
          ),
      });
      blocks = result.blocks;
      warnings.push(...result.warnings);
      usedOcr = result.usedOcr;
      if (usedOcr) method = result.blocks.length ? "hybrid" : "ocr";
      pageCount = result.pageCount;
      metadata = result.metadata;
      break;
    }
    case "docx": {
      report("Extracting DOCX content", 0.2);
      const result = await extractDocx(buffer);
      blocks = result.blocks;
      warnings.push(...result.warnings);
      metadata = result.metadata;
      break;
    }
    case "doc": {
      report("Recovering legacy .doc text", 0.2);
      const result = extractLegacyDoc(buffer);
      blocks = result.blocks;
      warnings.push(...result.warnings);
      method = "text";
      break;
    }
    case "epub": {
      report("Opening EPUB", 0.1);
      const result = await extractEpub(buffer, (info) =>
        report("Reading chapter", 0.1 + info.progress * 0.7, `${info.section} / ${info.total}`),
      );
      blocks = result.blocks;
      warnings.push(...result.warnings);
      metadata = result.metadata;
      break;
    }
    case "pptx": {
      report("Reading presentation", 0.1);
      const result = await extractPptx(buffer, (info) =>
        report("Reading slide", 0.1 + info.progress * 0.7, `${info.slide} / ${info.total}`),
      );
      blocks = result.blocks;
      warnings.push(...result.warnings);
      pageCount = result.slideCount;
      metadata = result.metadata;
      break;
    }
    case "html": {
      report("Parsing HTML", 0.3);
      const result = await extractHtml(await file.text());
      blocks = result.blocks;
      warnings.push(...result.warnings);
      metadata = result.metadata;
      break;
    }
    case "md": {
      report("Rendering Markdown", 0.3);
      const result = await extractMarkdown(await file.text());
      blocks = result.blocks;
      warnings.push(...result.warnings);
      break;
    }
    case "rtf": {
      report("Parsing RTF", 0.3);
      const result = extractRtf(await file.text());
      blocks = result.blocks;
      warnings.push(...result.warnings);
      break;
    }
    case "txt": {
      report("Reading text", 0.3);
      const result = await extractTxt(await file.text());
      blocks = result.blocks;
      warnings.push(...result.warnings);
      break;
    }
    default: {
      // Unknown extension: try to sniff text content.
      report("Attempting to read unknown format", 0.3);
      try {
        const text = await file.text();
        if (/[\x00-\x08]/.test(text.slice(0, 512))) {
          throw new Error("binary");
        }
        const result = await extractTxt(text);
        blocks = result.blocks;
        format = "txt";
        warnings.push(`Unrecognised extension ".${ext}" — treated as plain text.`);
      } catch {
        throw new Error(
          `Unsupported file type ".${ext}". Supported: PDF, DOCX, DOC, TXT, MD, EPUB, PPTX, HTML, RTF.`,
        );
      }
    }
  }

  if (blocks.length === 0) {
    throw new Error(
      usedOcr
        ? "No text could be extracted. The scan may be too low quality — try a higher-resolution scan."
        : "No readable text was found in this document.",
    );
  }

  report("Building chapters", 0.85);
  const chapters = buildChapters(blocks);
  const text = normalizeWhitespace(blocks.map((b) => b.text).join("\n\n"));
  const wordCount = countWords(text);
  const segments = buildSegments(blocks, chapters);

  if (segments.length === 0) {
    throw new Error("Document contains no speakable text.");
  }

  report("Ready", 1);

  return {
    id: uid("doc"),
    name: file.name,
    format,
    size: file.size,
    method,
    usedOcr,
    blocks,
    chapters,
    text,
    wordCount,
    characterCount: text.length,
    createdAt: Date.now(),
    warnings: dedupe(warnings),
    metadata: {
      ...metadata,
      pageCount,
    },
  };
}

export function documentFromText(text: string, name = "Pasted text"): ExtractedDocument {
  const blocks = normalizeWhitespace(text)
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 1)
    .map((p) => ({
      id: uid("blk"),
      kind: "paragraph" as const,
      text: p,
    }));

  if (blocks.length === 0) throw new Error("Nothing to read — the pasted text is empty.");

  const chapters = buildChapters(blocks);
  const normalized = normalizeWhitespace(blocks.map((b) => b.text).join("\n\n"));

  return {
    id: uid("doc"),
    name,
    format: "txt",
    size: new Blob([text]).size,
    method: "pasted",
    usedOcr: false,
    blocks,
    chapters,
    text: normalized,
    wordCount: countWords(normalized),
    characterCount: normalized.length,
    createdAt: Date.now(),
    warnings: [],
    metadata: {},
  };
}

export { buildSegments };

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)));
}
