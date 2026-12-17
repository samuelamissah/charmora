import { ImageResponse } from "next/og";

import { BrandIcon } from "@/lib/brand-icon";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

/** Browser tab icon. */
export default function Icon() {
  return new ImageResponse(<BrandIcon size={64} padding={0.08} />, size);
}
