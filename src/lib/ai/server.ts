/**
 * Server-only helpers shared by the Groq routes.
 */
import type { NextRequest } from "next/server";

/** Groq keys look like gsk_ followed by letters and digits. */
const KEY_PATTERN = /^gsk_[A-Za-z0-9]{20,}$/;

/**
 * The key to use for this request: the listener's own key from Settings
 * (sent as x-groq-key, never stored or logged here), else the server's.
 */
export function groqKeyFor(request: NextRequest): string | undefined {
  const own = request.headers.get("x-groq-key")?.trim();
  if (own && KEY_PATTERN.test(own)) return own;
  return process.env.GROQ_API_KEY || undefined;
}

export function keySourceFor(request: NextRequest): "user" | "server" | null {
  const own = request.headers.get("x-groq-key")?.trim();
  if (own && KEY_PATTERN.test(own)) return "user";
  return process.env.GROQ_API_KEY ? "server" : null;
}

/** Only accept calls from this site, so other pages can't spend the quota. */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
