/** A playable song, wherever it comes from. */
export interface MusicTrack {
  /** Unique across sources, e.g. "audius:91qKY0A". */
  id: string;
  source: "audius" | "deezer" | "local";
  title: string;
  artist: string;
  album?: string;
  /** Seconds (of the full song, even when only a preview plays). */
  duration: number;
  cover?: string;
  /** Large artwork for the full-screen view. */
  coverLarge?: string;
  /** Other servers holding the same artwork, tried if the first is down. */
  coverMirrors?: string[];
  /** Audio URL (object URL for songs on the device). */
  stream: string;
  /** Only a 30-second clip is available. */
  preview?: boolean;
  /** Link to the song on its home site, for credit. */
  link?: string;
}

export interface MusicSearchResult {
  full: MusicTrack[];
  previews: MusicTrack[];
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface Lyrics {
  /** Timed lines, when the song has synced lyrics. */
  lines?: LyricLine[];
  plain?: string;
  instrumental?: boolean;
}
