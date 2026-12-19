/**
 * Server-side proxy to Groq for text cleanup and summaries.
 *
 * The API key lives only on the server (GROQ_API_KEY). The browser sends small
 * chunks of text; this route forwards each one to Groq's OpenAI-compatible
 * chat endpoint and returns plain JSON. Every request is size-capped so a
 * single call stays well inside Groq's free-tier token limits.
 */
import { NextResponse, type NextRequest } from "next/server";

import { groqKey, isSameOrigin } from "@/lib/ai/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-120b";
/** Tried in order if the configured model has been retired. Groq retires models often. */
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
const MODELS_URL = "https://api.groq.com/openai/v1/models";

/** Hard caps on what one request may carry. The client chunks below these. */
const MAX_CLEANUP_CHARS = 6_000;
const MAX_CLEANUP_PARAGRAPHS = 60;
const MAX_SUMMARY_CHARS = 14_000;

type Task = "cleanup" | "notes" | "summary" | "recap";

/** The model actually in use; replaced if Groq says the configured one is gone. */
let resolvedModel: string | null = null;

function model() {
  return resolvedModel ?? (process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL);
}

async function pickAvailableModel(key: string): Promise<string | null> {
  try {
    const response = await fetch(MODELS_URL, { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: { id: string; active?: boolean }[] };
    const available = new Set((data.data ?? []).filter((m) => m.active !== false).map((m) => m.id));
    return FALLBACK_MODELS.find((id) => available.has(id) && id !== model()) ?? null;
  } catch {
    return null;
  }
}

/** Reasoning models think before answering; keep that short and out of the reply. */
function modelOptions(id: string): Record<string, unknown> {
  if (id.startsWith("openai/gpt-oss")) return { reasoning_effort: "low", include_reasoning: false };
  if (id.startsWith("qwen/")) return { reasoning_format: "hidden" };
  return {};
}

export async function GET() {
  return NextResponse.json({ enabled: Boolean(groqKey()), model: model() });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const key = groqKey();
  if (!key) {
    return NextResponse.json(
      { error: "AI tools are off. Add GROQ_API_KEY to the server environment." },
      { status: 503 },
    );
  }

  let body: { task?: Task; paragraphs?: unknown; text?: unknown; length?: unknown; title?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    switch (body.task) {
      case "cleanup":
        return await cleanup(key, body.paragraphs);
      case "notes":
      case "summary":
        return await summarize(key, body.task, body.text, body.length);
      case "recap":
        return await recap(key, body.text, body.title);
      default:
        return NextResponse.json({ error: "Unknown task." }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof GroqError) {
      return NextResponse.json(
        { error: error.message, retryAfter: error.retryAfter },
        { status: error.status },
      );
    }
    return NextResponse.json({ error: (error as Error).message || "AI request failed." }, { status: 500 });
  }
}

/* ------------------------------------------------------------------ */

const CLEANUP_PROMPT = `You repair text that was extracted from a document (PDF, scan, e-book) so it can be read aloud by a text-to-speech voice.

You receive a JSON object {"paragraphs": [...]}. For each paragraph:
- Rejoin words broken by line-end hyphens or stray spaces ("infor- mation" -> "information").
- Fix obvious OCR mistakes when the intended word is clear ("tlie" -> "the", "rn" read as "m").
- Remove page numbers, running headers and footers, footnote markers, and stray symbols.
- Expand nothing, summarise nothing, add nothing, and keep the original wording and language.
- If a paragraph is only noise (a page number, a header, a lone symbol), return "".

Reply with JSON only: {"paragraphs": [...]} containing exactly the same number of strings, in the same order.`;

async function cleanup(key: string, input: unknown) {
  if (!Array.isArray(input) || input.some((p) => typeof p !== "string")) {
    return NextResponse.json({ error: "paragraphs must be an array of strings." }, { status: 400 });
  }
  const paragraphs = input as string[];
  const size = paragraphs.reduce((sum, p) => sum + p.length, 0);
  if (paragraphs.length === 0 || paragraphs.length > MAX_CLEANUP_PARAGRAPHS || size > MAX_CLEANUP_CHARS) {
    return NextResponse.json({ error: "Chunk too large for one cleanup request." }, { status: 413 });
  }

  const content = await groq(key, {
    messages: [
      { role: "system", content: CLEANUP_PROMPT },
      { role: "user", content: JSON.stringify({ paragraphs }) },
    ],
    response_format: { type: "json_object" },
    temperature: 0.1,
    max_tokens: Math.min(8_000, Math.ceil(size / 2.5) + 400),
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new GroqError("The model returned malformed JSON.", 502);
  }
  const out = (parsed as { paragraphs?: unknown }).paragraphs;
  if (!Array.isArray(out) || out.length !== paragraphs.length) {
    throw new GroqError("The model changed the number of paragraphs.", 502);
  }
  return NextResponse.json({ paragraphs: out.map((p) => (typeof p === "string" ? p : "")) });
}

const NOTES_PROMPT = `You take dense notes on one section of a longer document. Write 5 to 12 short bullet points that capture the key facts, arguments, names, numbers and conclusions in this section. Plain text, one bullet per line starting with "- ". No preamble.`;

function summaryPrompt(length: "short" | "detailed") {
  return length === "short"
    ? `Summarise the document for someone who will listen to the summary instead of reading it. Write one to two short paragraphs of plain prose (no headings, no bullet points, no markdown) that cover the main point and the most important supporting ideas. Write in the same language as the document.`
    : `Summarise the document for someone who will listen to the summary instead of reading it. Write four to seven paragraphs of plain prose (no headings, no bullet points, no markdown). Walk through the main argument in order, keep key names, figures and conclusions, and end with the overall takeaway. Write in the same language as the document.`;
}

async function summarize(key: string, task: "notes" | "summary", text: unknown, length: unknown) {
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }
  if (text.length > MAX_SUMMARY_CHARS) {
    return NextResponse.json({ error: "Text too large for one summary request." }, { status: 413 });
  }
  const mode = length === "short" ? "short" : "detailed";

  const content = await groq(key, {
    messages: [
      { role: "system", content: task === "notes" ? NOTES_PROMPT : summaryPrompt(mode) },
      { role: "user", content: text },
    ],
    temperature: 0.3,
    max_tokens: task === "notes" ? 700 : mode === "short" ? 450 : 1_400,
  });

  return NextResponse.json({ text: content.trim() });
}

const RECAP_PROMPT = `A listener is coming back to a book or document they were listening to. You get the passage they heard just before they stopped. Write a short "Previously" recap so they can pick up the thread: two to four sentences of plain, warm prose in the present tense, about what has just been happening or being argued, with the names that matter. Say nothing about what comes next and invent nothing. No preamble, no headings, no quotation marks around the whole thing. Write in the same language as the passage.`;

async function recap(key: string, text: unknown, title: unknown) {
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }
  if (text.length > MAX_SUMMARY_CHARS) {
    return NextResponse.json({ error: "Text too large for one recap request." }, { status: 413 });
  }
  const name = typeof title === "string" && title.trim() ? `Title: ${title.trim().slice(0, 200)}\n\n` : "";
  const content = await groq(key, {
    messages: [
      { role: "system", content: RECAP_PROMPT },
      { role: "user", content: `${name}${text}` },
    ],
    temperature: 0.4,
    max_tokens: 260,
  });
  return NextResponse.json({ text: content.trim().replace(/^previously[,:.…]*\s*/i, "") });
}

/* ------------------------------------------------------------------ */

class GroqError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

async function groq(key: string, payload: Record<string, unknown>, retried = false): Promise<string> {
  const id = model();
  const body: Record<string, unknown> = { model: id, ...modelOptions(id), ...payload };
  // Reasoning tokens count toward max_tokens, so leave room for them.
  if (typeof body.max_tokens === "number" && Object.keys(modelOptions(id)).length) {
    body.max_tokens = (body.max_tokens as number) + 1_500;
  }
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (response.status === 429) {
    const header = Number(response.headers.get("retry-after"));
    throw new GroqError(
      "Groq's free-tier rate limit was reached. Waiting before trying again.",
      429,
      Number.isFinite(header) && header > 0 ? header : 20,
    );
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = data?.error?.message ?? "";
    } catch {
      /* ignore */
    }
    // Model retired or not available to this key: switch to one that is, once.
    if (response.status === 404 && !retried) {
      const replacement = await pickAvailableModel(key);
      if (replacement) {
        console.warn(`[ai] Groq model "${id}" unavailable; switching to "${replacement}".`);
        resolvedModel = replacement;
        return groq(key, payload, true);
      }
    }
    const status = response.status === 401 ? 503 : 502;
    const message =
      response.status === 401
        ? "Groq rejected the API key. Check GROQ_API_KEY."
        : `Groq request failed (${response.status})${detail ? `: ${detail}` : ""}`;
    throw new GroqError(message, status);
  }

  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) throw new GroqError("Groq returned an empty response.", 502);
  // Some models still inline their thinking; never pass it on.
  return raw.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
