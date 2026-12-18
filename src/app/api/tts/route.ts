/**
 * Cloud voice: one sentence in, WAV audio out, via Groq's text-to-speech.
 * Uses the site's GROQ_API_KEY for every listener.
 */
import { NextResponse, type NextRequest } from "next/server";

import { groqKey, isSameOrigin } from "@/lib/ai/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const TTS_URL = "https://api.groq.com/openai/v1/audio/speech";
const TTS_MODEL = process.env.GROQ_TTS_MODEL?.trim() || "canopylabs/orpheus-v1-english";
const MAX_CHARS = 400;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const key = groqKey();
  if (!key) {
    return NextResponse.json(
      { error: "The Cloud voice isn't set up on this site yet.", code: "no_key" },
      { status: 503 },
    );
  }

  let body: { text?: unknown; voice?: unknown; speed?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const voice = typeof body.voice === "string" ? body.voice : "";
  const speed = typeof body.speed === "number" && body.speed >= 0.5 && body.speed <= 2 ? body.speed : 1;
  if (!text || !voice) return NextResponse.json({ error: "text and voice are required." }, { status: 400 });
  if (text.length > MAX_CHARS) return NextResponse.json({ error: "Sentence too long." }, { status: 413 });

  const call = (withSpeed: boolean) =>
    fetch(TTS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: text,
        voice,
        response_format: "wav",
        sample_rate: 24000,
        ...(withSpeed && speed !== 1 ? { speed } : {}),
      }),
    });

  let response = await call(true);
  // Not every Groq voice model accepts `speed`; retry plainly if it complains.
  if (response.status === 400 && speed !== 1) {
    const detail = await response.clone().text();
    if (/speed/i.test(detail)) response = await call(false);
  }

  if (response.ok) {
    return new NextResponse(response.body, {
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  }

  let message = `Groq voice request failed (${response.status}).`;
  let code: string | undefined;
  let retryAfter: number | undefined;
  try {
    const data = await response.json();
    code = data?.error?.code;
    if (data?.error?.message) message = data.error.message;
  } catch {
    /* not JSON */
  }
  if (response.status === 401) message = "The Cloud voice is unavailable right now.";
  if (code === "model_terms_required") {
    // Only the site owner can fix this (accept the model terms in the Groq console).
    console.error("[tts] Groq voice model terms not accepted for this key");
    message = "The Cloud voice isn't switched on yet. Use the Neural voice for now.";
  }
  if (response.status === 429) {
    const header = Number(response.headers.get("retry-after"));
    retryAfter = Number.isFinite(header) && header > 0 ? header : 20;
    if (/per day|\(TPD\)|\(RPD\)/i.test(message)) {
      // The daily allowance is gone; waiting a minute won't help.
      code = "daily_limit";
      message = "Today's Cloud voice allowance is used up. It refills within a day.";
    } else {
      message = "The Cloud voice is busy. Waiting a moment before trying again.";
    }
  }
  const status = response.status === 429 ? 429 : response.status === 401 || code === "model_terms_required" ? 403 : 502;
  return NextResponse.json({ error: message, code, retryAfter }, { status });
}
