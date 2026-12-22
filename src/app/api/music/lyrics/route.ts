/**
 * Lyrics from LRCLIB (lrclib.net), a free, open lyrics library with timed
 * ("synced") lyrics for a great many songs. Looked up by title, artist and
 * length; the closest match within a few seconds wins.
 */
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

const LRCLIB = "https://lrclib.net/api";
const HEADERS = { "User-Agent": "Charmora (https://github.com/samuelamissah/charmora)", Accept: "application/json" };

interface LrclibRecord {
  trackName: string;
  artistName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

/** "Song (feat. X) - Remastered" -> "Song", for a better match. */
function cleanTitle(title: string) {
  return title
    .replace(/\s*[([](feat|ft|with|prod)\.?[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(remaster|remastered|radio edit|live|single version).*$/i, "")
    .trim();
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const track = cleanTitle(params.get("track")?.slice(0, 200) ?? "");
  const artist = (params.get("artist") ?? "").slice(0, 200).split(/,|&| x | feat\.? /i)[0].trim();
  const duration = Number(params.get("duration")) || 0;
  if (!track) return NextResponse.json({ error: "track is required" }, { status: 400 });

  let record: LrclibRecord | null = null;
  if (artist && duration) {
    const exact = new URLSearchParams({ track_name: track, artist_name: artist, duration: String(Math.round(duration)) });
    record = await getJson<LrclibRecord>(`${LRCLIB}/get?${exact}`);
  }
  if (!record) {
    const search = new URLSearchParams(artist ? { track_name: track, artist_name: artist } : { q: track });
    const found = (await getJson<LrclibRecord[]>(`${LRCLIB}/search?${search}`)) ?? [];
    const scored = found
      .filter((r) => r.plainLyrics || r.syncedLyrics || r.instrumental)
      .map((r) => ({ r, off: duration ? Math.abs(r.duration - duration) : 0 }))
      .sort((a, b) => Number(Boolean(b.r.syncedLyrics)) - Number(Boolean(a.r.syncedLyrics)) || a.off - b.off);
    // Timed lyrics only line up if the length matches; otherwise keep the words, drop the timing.
    const best = scored.find((s) => !duration || s.off <= 4) ?? scored[0];
    if (best) record = best.off <= 4 || !duration ? best.r : { ...best.r, syncedLyrics: null };
  }

  const headers = { "Cache-Control": "public, max-age=86400" };
  if (!record) return NextResponse.json({}, { headers });
  return NextResponse.json(
    {
      synced: record.syncedLyrics ?? undefined,
      plain: record.plainLyrics ?? undefined,
      instrumental: record.instrumental || undefined,
    },
    { headers },
  );
}
