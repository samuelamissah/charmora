/**
 * Turns a rendered page or a cover image into a small JPEG data URL.
 * Small enough (~20-50 KB) to keep in localStorage with the document.
 */
const COVER_WIDTH = 420;
const QUALITY = 0.74;

export function canvasToCover(source: HTMLCanvasElement | HTMLImageElement): string | undefined {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!width || !height) return undefined;

  const scale = Math.min(1, COVER_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL("image/jpeg", QUALITY);
  } catch {
    return undefined; // tainted canvas
  }
}

export async function imageUrlToCover(url: string): Promise<string | undefined> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
  } catch {
    return undefined;
  }
  return canvasToCover(img);
}
