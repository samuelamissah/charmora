/**
 * Writes an ID3v2.3 tag for an audiobook MP3: title, author, cover, chapter
 * markers (CHAP/CTOC, read by Apple Podcasts, BookPlayer, Pocket Casts, VLC…)
 * and the full text as lyrics (USLT), which many players show while playing.
 *
 * v2.3 rather than v2.4 because Apple and Windows players read it more reliably.
 */

export interface Id3Chapter {
  title: string;
  startMs: number;
  endMs: number;
}

export interface Id3Options {
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: string;
  comment?: string;
  cover?: { mime: string; bytes: Uint8Array };
  chapters?: Id3Chapter[];
  /** Full text, shown as lyrics. */
  lyrics?: string;
}

const MAX_TOC_ENTRIES = 255;

export function buildId3(options: Id3Options): Uint8Array {
  const frames: Uint8Array[] = [];
  frames.push(textFrame("TIT2", options.title));
  if (options.artist) frames.push(textFrame("TPE1", options.artist));
  frames.push(textFrame("TALB", options.album ?? options.title));
  frames.push(textFrame("TCON", options.genre ?? "Audiobook"));
  if (options.year) frames.push(textFrame("TYER", options.year));
  if (options.comment) frames.push(commentFrame("COMM", options.comment));
  if (options.cover) frames.push(pictureFrame(options.cover.mime, options.cover.bytes));

  const chapters = (options.chapters ?? []).slice(0, MAX_TOC_ENTRIES);
  if (chapters.length > 0) {
    const ids = chapters.map((_, i) => `ch${i}`);
    frames.push(tocFrame(ids));
    chapters.forEach((chapter, i) => frames.push(chapterFrame(ids[i], chapter)));
  }

  if (options.lyrics) frames.push(commentFrame("USLT", options.lyrics));

  const body = concat(frames);
  const header = new Uint8Array(10);
  header.set([0x49, 0x44, 0x33, 3, 0, 0]); // "ID3", v2.3.0, no flags
  header.set(syncsafe(body.length), 6);
  return concat([header, body]);
}

/* ------------------------------- frames ------------------------------- */

function frame(id: string, content: Uint8Array): Uint8Array {
  const out = new Uint8Array(10 + content.length);
  out.set(latin1(id), 0);
  new DataView(out.buffer).setUint32(4, content.length); // v2.3: plain 32-bit size
  out.set(content, 10);
  return out;
}

/** Encoding 1 = UTF-16 with BOM, so any language survives. */
function textFrame(id: string, text: string): Uint8Array {
  return frame(id, concat([new Uint8Array([1]), utf16(text)]));
}

/** COMM and USLT share a layout: encoding, language, description, text. */
function commentFrame(id: "COMM" | "USLT", text: string): Uint8Array {
  return frame(id, concat([new Uint8Array([1]), latin1("eng"), utf16(""), new Uint8Array([0, 0]), utf16(text)]));
}

function pictureFrame(mime: string, bytes: Uint8Array): Uint8Array {
  // encoding 0, MIME, picture type 3 (front cover), empty description.
  return frame("APIC", concat([new Uint8Array([0]), latin1(mime), new Uint8Array([0, 3, 0]), bytes]));
}

function tocFrame(childIds: string[]): Uint8Array {
  const parts: Uint8Array[] = [
    latin1("toc"),
    new Uint8Array([0]),
    new Uint8Array([0x03, childIds.length]), // top-level + ordered
  ];
  for (const id of childIds) parts.push(latin1(id), new Uint8Array([0]));
  return frame("CTOC", concat(parts));
}

function chapterFrame(id: string, chapter: Id3Chapter): Uint8Array {
  const times = new Uint8Array(16);
  const view = new DataView(times.buffer);
  view.setUint32(0, Math.max(0, Math.round(chapter.startMs)));
  view.setUint32(4, Math.max(0, Math.round(chapter.endMs)));
  view.setUint32(8, 0xffffffff); // byte offsets unused
  view.setUint32(12, 0xffffffff);
  return frame("CHAP", concat([latin1(id), new Uint8Array([0]), times, textFrame("TIT2", chapter.title)]));
}

/* ------------------------------- helpers ------------------------------- */

function syncsafe(n: number): Uint8Array {
  return new Uint8Array([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
}

function latin1(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/** UTF-16LE with a byte-order mark. */
function utf16(text: string): Uint8Array {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[3 + i * 2] = code >> 8;
  }
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
