import { ImageResponse } from "next/og";

import { BrandIcon } from "@/lib/brand-icon";

export const dynamic = "force-static";

export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }, { size: "maskable" }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const maskable = size === "maskable";
  const px = maskable ? 512 : Number(size) === 192 ? 192 : 512;
  // Maskable icons get cropped to a circle or squircle, so keep the mark well inside.
  return new ImageResponse(<BrandIcon size={px} padding={maskable ? 0.28 : 0.16} />, { width: px, height: px });
}
