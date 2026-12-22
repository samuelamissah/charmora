/**
 * Music search for the Music section.
 *
 *  - Full songs come from Audius, a free, open music network (mostly
 *    independent artists). No key needed; streams are free to play.
 *  - Popular songs come from Deezer's public catalogue as 30-second previews,
 *    which is all that may be played without a paid subscription.
 *
 * Done on the server because Deezer's API doesn't allow browser requests.
 */
import { NextResponse, type NextRequest } from "next/server";

import type { MusicSearchResult, MusicTrack } from "@/lib/music/types";

export const runtime = "nodejs";

const AUDIUS = "https://api.audius.co/v1";
const APP = "Charmora";

interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  permalink?: string;
  is_streamable?: boolean;
  is_stream_gated?: boolean;
  is_delete?: boolean;
  artwork?: (Record<string, string> & { mirrors?: string[] }) | null;
  user?: { name?: string; handle?: string };
}

interface DeezerTrack {
  id: number;
  title: string;
  duration: number;
  preview: string;
  link?: string;
  readable?: boolean;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string; cover_xl?: string };
}

/** Audius artwork can live on several servers; some are often down. */
function mirrorsOf(artwork: AudiusTrack["artwork"]): string[] | undefined {
  const mirrors = (artwork as { mirrors?: string[] } | null | undefined)?.mirrors;
  return Array.isArray(mirrors) ? mirrors.filter((m) => typeof m === "string").slice(0, 3) : undefined;
}

function fromAudius(t: AudiusTrack): MusicTrack | null {
  if (t.is_streamable === false || t.is_stream_gated || t.is_delete) return null;
  return {
    id: `audius:${t.id}`,
    source: "audius",
    title: t.title,
    artist: t.user?.name || t.user?.handle || "Unknown artist",
    duration: t.duration,
    cover: t.artwork?.["150x150"],
    coverMirrors: mirrorsOf(t.artwork),
    coverLarge: t.artwork?.["1000x1000"] ?? t.artwork?.["480x480"],
    stream: `${AUDIUS}/tracks/${encodeURIComponent(t.id)}/stream?app_name=${APP}`,
    link: t.permalink ? `https://audius.co${t.permalink}` : undefined,
  };
}

function fromDeezer(t: DeezerTrack): MusicTrack | null {
  if (!t.preview || t.readable === false) return null;
  return {
    id: `deezer:${t.id}`,
    source: "deezer",
    title: t.title,
    artist: t.artist?.name ?? "Unknown artist",
    album: t.album?.title,
    duration: t.duration,
    cover: t.album?.cover_medium,
    coverLarge: t.album?.cover_xl ?? t.album?.cover_medium,
    stream: t.preview,
    preview: true,
    link: t.link,
  };
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 120) ?? "";

  if (!q) {
    // Nothing typed: what's popular on Audius this week.
    const trending = await getJson<{ data: AudiusTrack[] }>(`${AUDIUS}/tracks/trending?app_name=${APP}&time=week&limit=30`);
    const result: MusicSearchResult = {
      full: (trending?.data ?? []).map(fromAudius).filter((t): t is MusicTrack => Boolean(t)).slice(0, 24),
      previews: [],
    };
    return NextResponse.json(result, { headers: { "Cache-Control": "public, max-age=900" } });
  }

  const [audius, deezer] = await Promise.all([
    getJson<{ data: AudiusTrack[] }>(`${AUDIUS}/tracks/search?query=${encodeURIComponent(q)}&app_name=${APP}&limit=30`),
    getJson<{ data: DeezerTrack[] }>(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=20`),
  ]);
  const result: MusicSearchResult = {
    full: (audius?.data ?? []).map(fromAudius).filter((t): t is MusicTrack => Boolean(t)).slice(0, 20),
    previews: (deezer?.data ?? []).map(fromDeezer).filter((t): t is MusicTrack => Boolean(t)).slice(0, 15),
  };
  if (!audius && !deezer) {
    return NextResponse.json({ error: "Music search isn't reachable right now. Try again in a moment." }, { status: 502 });
  }
  return NextResponse.json(result, { headers: { "Cache-Control": "public, max-age=600" } });
}
