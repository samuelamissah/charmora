/**
 * DOCX extraction via Mammoth (browser build).
 *
 * Mammoth converts the OOXML into semantic HTML which we then walk to rebuild
 * headings, paragraphs, lists and blockquotes — preserving document order.
 */
import type { BlockKind, DocumentBlock } from "@/lib/types";
import { makeBlock } from "./chapters";

export interface DocxResult {
  blocks: DocumentBlock[];
  warnings: string[];
  metadata: { title?: string; author?: string };
}

export async function extractDocx(data: ArrayBuffer): Promise<DocxResult> {
  const mammoth = await import("mammoth/mammoth.browser");
  const warnings: string[] = [];

  const result = await mammoth.convertToHtml({ arrayBuffer: data });
  for (const message of result.messages ?? []) {
    if (message.type === "warning" || message.type === "error") {
      warnings.push(message.message);
    }
  }

  const blocks = htmlToBlocks(result.value);
  if (blocks.length === 0) {
    const raw = await mammoth.extractRawText({ arrayBuffer: data });
    for (const paragraph of raw.value.split(/\n\s*\n/)) {
      const block = makeBlock(paragraph, "paragraph");
      if (block) blocks.push(block);
    }
  }

  return { blocks, warnings, metadata: {} };
}

/** Convert a semantic HTML string into ordered document blocks. */
export function htmlToBlocks(html: string): DocumentBlock[] {
  if (typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;
  body.querySelectorAll("script, style, noscript").forEach((el) => el.remove());

  const blocks: DocumentBlock[] = [];
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      switch (tag) {
        case "h1": {
          push(child.textContent ?? "", "title", 1);
          break;
        }
        case "h2": {
          push(child.textContent ?? "", "heading", 2);
          break;
        }
        case "h3":
        case "h4":
        case "h5":
        case "h6": {
          push(child.textContent ?? "", "heading", Number(tag[1]));
          break;
        }
        case "p": {
          push(child.textContent ?? "", "paragraph");
          break;
        }
        case "blockquote": {
          push(child.textContent ?? "", "quote");
          break;
        }
        case "figcaption": {
          push(child.textContent ?? "", "caption");
          break;
        }
        case "li": {
          push(child.textContent ?? "", "list");
          break;
        }
        case "pre":
        case "code": {
          push(child.textContent ?? "", "quote");
          break;
        }
        case "ul":
        case "ol": {
          for (const li of Array.from(child.children)) push(li.textContent ?? "", "list");
          break;
        }
        case "table": {
          for (const row of Array.from(child.querySelectorAll("tr"))) {
            const text = Array.from(row.children)
              .map((cell) => cell.textContent?.trim() ?? "")
              .filter(Boolean)
              .join(" - ");
            push(text, "paragraph");
          }
          break;
        }
        case "div":
        case "section":
        case "article":
        case "header":
        case "footer":
        case "main":
        case "aside": {
          const hasBlockChildren = child.querySelector("p,h1,h2,h3,h4,h5,h6,li,blockquote,table");
          if (hasBlockChildren) walk(child);
          else push(child.textContent ?? "", "paragraph");
          break;
        }
        default: {
          const text = (child.textContent ?? "").trim();
          if (text) push(text, "paragraph");
        }
      }
    }
  };

  function push(text: string, kind: BlockKind, level?: number) {
    const block = makeBlock(text, kind, level ? { level } : {});
    if (block) blocks.push(block);
  }

  walk(body);
  return blocks;
}
