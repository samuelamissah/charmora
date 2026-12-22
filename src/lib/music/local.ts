/**
 * Songs from the listener's own device. Title, artist, album and cover are
 * read from the file's ID3 tags (MP3) where present; otherwise from a file
 * name like "Artist - Title.mp3". Nothing is uploaded.
 */
import type { MusicTrack } from "./types";

export const AUDIO_ACCEPT = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.webm";

interface Tags {
  title?: string;
  artist?: string;
  album?: string;
  cover?: string;
}

function syncsafe(b: Uint8Array, o: number) {
  return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
}

function decodeText(bytes: Uint8Array): string {
  const encoding = bytes[0];
  const body = bytes.subarray(1);
  const label = encoding === 0 ? "latin1" : encoding === 3 ? "utf-8" : encoding === 2 ? "utf-16be" : "utf-16";
  return new TextDecoder(label).decode(body).replace(/\0+$/g, "").split("\0")[0].trim();
}

/** Minimal ID3v2.3/2.4 reader: TIT2, TPE1, TALB and APIC. */
async function readId3(file: File): Promise<Tags> {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return {};
  const version = head[3];
  const size = syncsafe(head, 6);
  const bytes = new Uint8Array(await file.slice(10, 10 + Math.min(size, 8_000_000)).arrayBuffer());
  const tags: Tags = {};
  let o = 0;
  while (o + 10 <= bytes.length) {
    const id = String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const length =
      version === 4
        ? syncsafe(bytes, o + 4)
        : (bytes[o + 4] << 24) | (bytes[o + 5] << 16) | (bytes[o + 6] << 8) | bytes[o + 7];
    const data = bytes.subarray(o + 10, o + 10 + length);
    if (id === "TIT2") tags.title = decodeText(data);
    else if (id === "TPE1") tags.artist = decodeText(data);
    else if (id === "TALB") tags.album = decodeText(data);
    else if (id === "APIC" && !tags.cover) {
      const encoding = data[0];
      let p = 1;
      const mimeEnd = data.indexOf(0, p);
      const mime = new TextDecoder("latin1").decode(data.subarray(p, mimeEnd)) || "image/jpeg";
      p = mimeEnd + 2; // skip terminator and picture type
      if (encoding === 1 || encoding === 2) {
        while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < data.length && data[p] !== 0) p += 1;
        p += 1;
      }
      const image = data.slice(p);
      tags.cover = URL.createObjectURL(new Blob([image], { type: mime.includes("/") ? mime : `image/${mime.toLowerCase()}` }));
    }
    o += 10 + length;
  }
  return tags;
}

function durationOf(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => resolve(0);
    audio.src = url;
  });
}

export async function trackFromFile(file: File): Promise<MusicTrack> {
  const stream = URL.createObjectURL(file);
  const [tags, duration] = await Promise.all([readId3(file).catch(() => ({}) as Tags), durationOf(stream)]);
  const base = file.name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  const [nameArtist, nameTitle] = base.includes(" - ") ? base.split(" - ", 2) : ["", base];
  return {
    id: `local:${file.name}:${file.size}:${file.lastModified}`,
    source: "local",
    title: tags.title || nameTitle.trim() || base,
    artist: tags.artist || nameArtist.trim() || "On this device",
    album: tags.album,
    duration,
    cover: tags.cover,
    coverLarge: tags.cover,
    stream,
  };
}
