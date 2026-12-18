/**
 * Square audiobook artwork (audiobook apps show covers square).
 * With a real cover (PDF first page, EPUB cover) it sits centred on deep plum;
 * otherwise the title is typeset like the in-app covers.
 */

const SIZE = 1000;
const PLUM = "#542B46";
const GOLD = "#D6AD72";
const IVORY = "#F7F3ED";

export async function makeAudiobookCover(options: {
  title: string;
  author?: string;
  image?: string;
}): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = PLUM;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const serif = fontFamily("--font-dm-serif", "Georgia, serif");
  const sans = fontFamily("--font-dm-sans", "system-ui, sans-serif");
  await document.fonts?.ready;

  const image = options.image ? await loadImage(options.image).catch(() => null) : null;

  if (image) {
    // The page itself, with a soft shadow, filling most of the square.
    const maxH = SIZE * 0.8;
    const maxW = SIZE * 0.8;
    const scale = Math.min(maxW / image.width, maxH / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    const x = (SIZE - w) / 2;
    const y = (SIZE - h) / 2;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = IVORY;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.drawImage(image, x, y, w, h);
  } else {
    // Bookmark ribbon, gold rule, title and author.
    ctx.fillStyle = GOLD;
    ribbon(ctx, 96, 0, 44, 120);

    const margin = 96;
    const maxWidth = SIZE - margin * 2;
    let fontSize = 104;
    let lines: string[] = [];
    for (; fontSize >= 52; fontSize -= 6) {
      ctx.font = `${fontSize}px ${serif}`;
      lines = wrap(ctx, options.title, maxWidth);
      if (lines.length <= 5) break;
    }
    lines = lines.slice(0, 6);
    const lineHeight = fontSize * 1.08;
    const blockBottom = SIZE - 230;
    let y = blockBottom - (lines.length - 1) * lineHeight;

    ctx.fillStyle = GOLD;
    ctx.fillRect(margin, y - fontSize - 36, 120, 4);

    ctx.fillStyle = IVORY;
    ctx.font = `${fontSize}px ${serif}`;
    ctx.textBaseline = "alphabetic";
    for (const line of lines) {
      ctx.fillText(line, margin, y);
      y += lineHeight;
    }

    if (options.author) {
      ctx.fillStyle = GOLD;
      ctx.font = `34px ${sans}`;
      ctx.fillText(truncate(ctx, options.author, maxWidth), margin, SIZE - 150);
    }
  }

  ctx.fillStyle = "rgba(247,243,237,0.55)";
  ctx.font = `500 22px ${sans}`;
  ctx.textAlign = "right";
  ctx.fillText("CHARMORA AUDIOBOOK", SIZE - 60, SIZE - 52);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not draw the cover"))), "image/jpeg", 0.88),
  );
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

/** The family next/font registered, so the canvas uses the same typefaces as the app. */
function fontFamily(variable: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => truncate(ctx, l, maxWidth));
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("cover image failed"));
    img.src = src;
  });
}
