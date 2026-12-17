/**
 * Server-only helpers shared by the Groq routes.
 */
import type { NextRequest } from "next/server";

/** The site's Groq key. Every listener uses it; it never reaches the browser. */
export function groqKey(): string | undefined {
  return process.env.GROQ_API_KEY?.trim() || undefined;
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
