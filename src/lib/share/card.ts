/**
 * Shareable quote cards: a line from the book set in DM Serif on plum, with
 * the title, the author and the Charmora mark. The same drawing is used for
 * the still image and for every frame of the video, where the words light up
 * as they're spoken.
 */

export const CARD_SIZE = 1080;
const PLUM = "#542B46";
const GOLD = "#D6AD72";
const IVORY = "#F7F3ED";
const MUTED = "#C9B3C1";

export interface CardContent {
  quote: string;
  title: string;
  author?: string;
}

export interface CardLayout {
  fontSize: number;
  lineHeight: number;
  lines: { words: { text: string; x: number; start: number; end: number }[]; y: number }[];
}

export function fontFamily(variable: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
}

const MARGIN = 104;
const TEXT_TOP = 330;
const TEXT_BOTTOM = 850;

/**
 * Picks the largest size at which the quote fits, and works out where each
 * word goes and when (as a share of the clip) it's spoken.
 */
export function layoutCard(ctx: CanvasRenderingContext2D, quote: string): CardLayout {
  const serif = fontFamily("--font-dm-serif", "Georgia, serif");
  const words = quote.replace(/\s+/g, " ").trim().split(" ");
  const maxWidth = CARD_SIZE - MARGIN * 2;
  let fontSize = 76;
  let rows: string[][] = [];
  for (; fontSize >= 30; fontSize -= 2) {
    ctx.font = `${fontSize}px ${serif}`;
    rows = [];
    let row: string[] = [];
    for (const word of words) {
      const next = [...row, word].join(" ");
      if (row.length && ctx.measureText(next).width > maxWidth) {
        rows.push(row);
        row = [word];
      } else row.push(word);
    }
    if (row.length) rows.push(row);
    if (rows.length * fontSize * 1.24 <= TEXT_BOTTOM - TEXT_TOP) break;
  }
  const lineHeight = fontSize * 1.24;
  const blockHeight = rows.length * lineHeight;
  const top = TEXT_TOP + Math.max(0, (TEXT_BOTTOM - TEXT_TOP - blockHeight) / 2) + fontSize;

  // Timing: words take time in proportion to their length, plus a little for pauses.
  const weights = words.map((w) => w.length + 1 + (/[,;:]$/.test(w) ? 3 : /[.!?]$/.test(w) ? 5 : 0));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  let k = 0;
  ctx.font = `${fontSize}px ${serif}`;
  const space = ctx.measureText(" ").width;
  const lines = rows.map((row, r) => {
    let x = MARGIN;
    const placed = row.map((text) => {
      const start = acc / totalWeight;
      acc += weights[k];
      k += 1;
      const word = { text, x, start, end: acc / totalWeight };
      x += ctx.measureText(text).width + space;
      return word;
    });
    return { words: placed, y: top + r * lineHeight };
  });
  return { fontSize, lineHeight, lines };
}

function ribbon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w / 2, y + h - w * 0.45);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

/**
 * Draws the card. `progress` (0..1) lights the words up to that point; leave
 * it undefined for the still image, where every word is lit.
 */
export function drawCard(
  ctx: CanvasRenderingContext2D,
  content: CardContent,
  layout: CardLayout,
  progress?: number,
) {
  const serif = fontFamily("--font-dm-serif", "Georgia, serif");
  const sans = fontFamily("--font-dm-sans", "system-ui, sans-serif");
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = PLUM;
  ctx.fillRect(0, 0, CARD_SIZE, CARD_SIZE);

  ctx.fillStyle = GOLD;
  ribbon(ctx, MARGIN, 0, 46, 132);

  // Opening quotation mark.
  ctx.font = `220px ${serif}`;
  ctx.fillStyle = GOLD;
  ctx.fillText("“", MARGIN - 12, TEXT_TOP + 10);

  ctx.font = `${layout.fontSize}px ${serif}`;
  for (const line of layout.lines) {
    for (const word of line.words) {
      let alpha = 1;
      if (progress !== undefined) {
        const t = (progress - word.start) / Math.max(0.0001, word.end - word.start);
        alpha = 0.34 + 0.66 * Math.max(0, Math.min(1, t));
      }
      ctx.fillStyle = `rgba(247,243,237,${alpha})`;
      ctx.fillText(word.text, word.x, line.y);
    }
  }

  // Source.
  const maxWidth = CARD_SIZE - MARGIN * 2 - 260;
  ctx.fillStyle = GOLD;
  ctx.fillRect(MARGIN, 902, 72, 4);
  ctx.fillStyle = IVORY;
  ctx.font = `500 30px ${sans}`;
  ctx.fillText(truncate(ctx, content.title, maxWidth), MARGIN, 956);
  if (content.author) {
    ctx.fillStyle = MUTED;
    ctx.font = `26px ${sans}`;
    ctx.fillText(truncate(ctx, content.author, maxWidth), MARGIN, 994);
  }

  // Mark.
  ctx.textAlign = "right";
  ctx.fillStyle = IVORY;
  ctx.font = `36px ${serif}`;
  ctx.fillText("Charmora", CARD_SIZE - MARGIN, 994);
  const wordWidth = ctx.measureText("Charmora").width;
  ctx.fillStyle = GOLD;
  ribbon(ctx, CARD_SIZE - MARGIN - wordWidth - 30, 966, 14, 28);

  if (progress !== undefined) {
    ctx.fillStyle = "rgba(247,243,237,0.12)";
    ctx.fillRect(0, CARD_SIZE - 8, CARD_SIZE, 8);
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, CARD_SIZE - 8, CARD_SIZE * Math.max(0, Math.min(1, progress)), 8);
  }
  ctx.restore();
}

/** A finished card as a PNG. */
export async function renderCardImage(content: CardContent): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_SIZE;
  canvas.height = CARD_SIZE;
  const ctx = canvas.getContext("2d")!;
  drawCard(ctx, content, layoutCard(ctx, content.quote));
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not draw the card"))), "image/png"),
  );
}

/** The best video format this browser can record; MP4 first, since every app accepts it. */
export function videoMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

/**
 * Records the card as a video with the narration: the words light up in step
 * with the voice. Runs in real time, so a 20-second clip takes 20 seconds.
 */
export async function recordCardVideo(
  content: CardContent,
  audio: { samples: Float32Array; sampleRate: number },
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const mimeType = videoMimeType();
  if (!mimeType) throw new Error("This browser can't record video. Share the image and audio instead.");
  await document.fonts?.ready;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_SIZE;
  canvas.height = CARD_SIZE;
  const ctx = canvas.getContext("2d")!;
  const layout = layoutCard(ctx, content.quote);
  drawCard(ctx, content, layout, 0);

  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new Ctor();
  const destination = audioCtx.createMediaStreamDestination();
  const buffer = audioCtx.createBuffer(1, audio.samples.length, audio.sampleRate);
  buffer.getChannelData(0).set(audio.samples);
  const speech = buffer.duration;
  const lead = 0.6;
  const tail = 1.2;

  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000, audioBitsPerSecond: 128_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  await audioCtx.resume();
  recorder.start(250);
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  const startAt = audioCtx.currentTime + lead;
  source.start(startAt);

  await new Promise<void>((resolve, reject) => {
    const total = lead + speech + tail;
    const frame = () => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const t = audioCtx.currentTime - startAt;
      drawCard(ctx, content, layout, Math.max(0, Math.min(1, t / speech)));
      onProgress(Math.min(1, (t + lead) / total));
      if (t >= speech + tail) resolve();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }).finally(() => {
    if (recorder.state !== "inactive") recorder.stop();
    source.stop();
  });

  await stopped;
  stream.getTracks().forEach((track) => track.stop());
  void audioCtx.close();
  return new Blob(parts, { type: mimeType.split(";")[0] });
}

/** Opens the phone's share sheet with the file, or downloads it where sharing files isn't possible. */
export async function shareOrDownload(file: File, text: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "cancelled";
      // Some browsers refuse certain file types: fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
