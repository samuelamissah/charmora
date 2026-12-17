/**
 * The Charmora app icon as an ImageResponse tree (rendered to PNG by next/og):
 * a gold sound-wave mark in a ring, on deep plum.
 */
export function BrandIcon({ size, padding = 0.22 }: { size: number; padding?: number }) {
  const ring = size * (1 - padding * 2);
  const stroke = Math.max(2, Math.round(size * 0.035));
  const bar = Math.round(size * 0.07);
  const heights = [0.2, 0.42, 0.3, 0.14];
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "#542B46",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: ring,
          height: ring,
          borderRadius: "50%",
          border: `${stroke}px solid #D6AD72`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: Math.round(bar * 0.7),
        }}
      >
        {heights.map((h, i) => (
          <div key={i} style={{ width: bar, height: Math.round(size * h), borderRadius: bar, background: "#D6AD72" }} />
        ))}
      </div>
    </div>
  );
}
