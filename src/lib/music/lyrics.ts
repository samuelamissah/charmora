import type { LyricLine, Lyrics, MusicTrack } from "./types";

/** Parses LRC text ("[01:23.45] line"), including several stamps on one line. */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, "").replace(/<\d+:\d+(?:\.\d+)?>/g, "").trim();
    for (const m of stamps) {
      lines.push({ time: Number(m[1]) * 60 + Number(m[2].replace(":", ".")), text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

/** Index of the line being sung at `time`, or -1 before the first line. */
export function currentLine(lines: LyricLine[], time: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= time + 0.15) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

const cache = new Map<string, Promise<Lyrics>>();

export function fetchLyrics(track: MusicTrack): Promise<Lyrics> {
  const key = `${track.artist}|${track.title}|${Math.round(track.duration)}`;
  let pending = cache.get(key);
  if (!pending) {
    const params = new URLSearchParams({ track: track.title, artist: track.artist, duration: String(Math.round(track.duration)) });
    pending = fetch(`/api/music/lyrics?${params}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: { synced?: string; plain?: string; instrumental?: boolean }) => ({
        lines: data.synced ? parseLrc(data.synced) : undefined,
        plain: data.plain,
        instrumental: data.instrumental,
      }))
      .catch(() => {
        cache.delete(key);
        return {};
      });
    cache.set(key, pending);
  }
  return pending;
}
