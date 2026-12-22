"use client";

import * as React from "react";
import { Loader2, Search, X } from "lucide-react";

import { Artwork } from "@/components/music/music-player";
import { Input } from "@/components/ui/input";
import { useMounted } from "@/hooks/use-mounted";
import { useMusic } from "@/hooks/use-music";
import { AUDIO_ACCEPT, trackFromFile } from "@/lib/music/local";
import { useMusicStore } from "@/lib/music/store";
import type { MusicSearchResult, MusicTrack } from "@/lib/music/types";
import { cn, formatDuration } from "@/lib/utils";

export default function MusicPage() {
  const mounted = useMounted();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<MusicSearchResult | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [local, setLocal] = React.useState<MusicTrack[]>([]);
  const [reading, setReading] = React.useState(false);
  const recent = useMusicStore((s) => s.recent);

  // Search as you type, after a short pause.
  React.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const response = await fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Search failed.");
        setResults(data as MusicSearchResult);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, query.trim() ? 400 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    try {
      const tracks = await Promise.all(Array.from(files).map(trackFromFile));
      setLocal((prev) => [...prev, ...tracks.filter((t) => !prev.some((p) => p.id === t.id))]);
    } finally {
      setReading(false);
    }
  };

  const typed = query.trim().length > 0;

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-[clamp(2.1rem,6vw,2.6rem)] leading-[1.05] tracking-[-0.01em] text-plum dark:text-foreground">
        Music
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
        Search free music, hear previews of the hits, or play songs from your phone, with the lyrics as they&apos;re
        sung.
      </p>

      <div className="relative mt-8">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Songs, artists, moods…"
          aria-label="Search music"
          className="h-12 rounded-full pl-11 pr-11 text-[15px]"
        />
        {searching ? (
          <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : (
          query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {error && <p className="mt-6 text-sm text-destructive">{error}</p>}

      {/* Songs on this device */}
      <section className="mt-10" aria-labelledby="local-heading">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="local-heading" className="kicker">
            On this phone
          </h2>
          <label className="link cursor-pointer text-sm text-foreground">
            {reading ? "Reading…" : local.length ? "Add more songs" : "Choose songs"}
            <input
              type="file"
              accept={AUDIO_ACCEPT}
              multiple
              className="sr-only"
              onChange={(e) => {
                void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {local.length ? (
          <TrackList tracks={local} />
        ) : (
          <p className="border-y border-border py-5 text-sm text-muted-foreground">
            Pick songs you have saved and they play here in full, with synced lyrics when they can be found. They stay
            on your phone.
          </p>
        )}
      </section>

      {mounted && !typed && recent.length > 0 && (
        <section className="mt-10">
          <h2 className="kicker mb-3">Played recently</h2>
          <TrackList tracks={recent.slice(0, 8)} />
        </section>
      )}

      {results && results.previews.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="kicker">Hits · 30-second previews</h2>
            <span className="text-xs text-muted-foreground">Full chart songs need a paid service</span>
          </div>
          <TrackList tracks={results.previews} />
        </section>
      )}

      {results && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="kicker">{typed ? "Full songs, free" : "Trending this week, free"}</h2>
            <a href="https://audius.co" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground">
              From independent artists on Audius
            </a>
          </div>
          {results.full.length ? (
            <TrackList tracks={results.full} />
          ) : (
            <p className="border-y border-border py-5 text-sm text-muted-foreground">No free full songs matched that.</p>
          )}
        </section>
      )}
    </div>
  );
}

function TrackList({ tracks }: { tracks: MusicTrack[] }) {
  const { playQueue, track: current, playing } = useMusic();
  return (
    <ul className="divide-y divide-border border-y border-border">
      {tracks.map((track, i) => {
        const isCurrent = current?.id === track.id;
        return (
          <li key={track.id}>
            <button
              type="button"
              onClick={() => playQueue(tracks, i)}
              className={cn(
                "flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-accent/60 sm:gap-4 sm:px-2",
                isCurrent && "bg-accent/60",
              )}
            >
              <Artwork track={track} className="h-12 w-12" />
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-[15px]", isCurrent && "font-medium text-plum dark:text-gold")}>
                  {track.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ""}
                </span>
              </span>
              {track.preview && (
                <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Preview
                </span>
              )}
              <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
                {isCurrent && playing ? "▶" : track.duration ? formatDuration(track.duration) : ""}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
