/**
 * The Charmora app icon as an ImageResponse tree (rendered to PNG by next/og):
 * a gold bookmark ribbon hanging from the top edge of a deep plum page.
 */
export function BrandIcon({ size, padding = 0.22 }: { size: number; padding?: number }) {
  // Larger padding (maskable icons) keeps the ribbon inside the safe zone.
  const scale = 1 - padding * 0.6;
  const width = Math.round(size * 0.3 * scale);
  const height = Math.round(size * 0.68 * scale);
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "#542B46",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
      }}
    >
      <svg width={width} height={height} viewBox="0 0 12 20">
        <path d="M0 0H12V19.5L6 15L0 19.5Z" fill="#D6AD72" />
      </svg>
    </div>
  );
}
