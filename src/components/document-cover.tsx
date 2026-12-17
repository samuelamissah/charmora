import { cn } from "@/lib/utils";

/**
 * A typeset "cover" for a document: plum, ivory or gold stock picked from the
 * title so the same document always gets the same cover.
 */
const STOCKS = [
  { bg: "bg-[#542B46]", ink: "text-[#F7F3ED]", rule: "bg-[#D6AD72]", meta: "text-[#D6AD72]" },
  { bg: "bg-[#EFE6D8]", ink: "text-[#542B46]", rule: "bg-[#542B46]", meta: "text-[#542B46]/70" },
  { bg: "bg-[#3B1E31]", ink: "text-[#EBD3AE]", rule: "bg-[#D6AD72]", meta: "text-[#D6AD72]/80" },
  { bg: "bg-[#D6AD72]", ink: "text-[#3B1E31]", rule: "bg-[#3B1E31]", meta: "text-[#3B1E31]/70" },
] as const;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

interface DocumentCoverProps {
  title: string;
  format: string;
  author?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function DocumentCover({ title, format, author, size = "md", className }: DocumentCoverProps) {
  const stock = STOCKS[hash(title) % STOCKS.length];
  const dims = {
    sm: "h-12 w-9 p-1.5",
    md: "h-[132px] w-[96px] p-2.5",
    lg: "h-[220px] w-[160px] p-4",
  }[size];
  const titleSize = { sm: "text-[5px]", md: "text-[12px]", lg: "text-[19px]" }[size];

  return (
    <div
      aria-hidden
      className={cn(
        "relative flex shrink-0 flex-col overflow-hidden rounded-[3px] shadow-[0_1px_2px_rgba(42,22,34,0.18),0_8px_20px_-10px_rgba(42,22,34,0.45)]",
        stock.bg,
        dims,
        className,
      )}
    >
      {/* spine shading */}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[6%] bg-black/15" />
      <span className="pointer-events-none absolute inset-y-0 left-[6%] w-px bg-white/10" />

      {size !== "sm" && (
        <span className={cn("font-mono uppercase tracking-[0.18em]", stock.meta, size === "lg" ? "text-[9px]" : "text-[6.5px]")}>
          {format}
        </span>
      )}
      <span className={cn("mt-auto block h-px w-1/3", stock.rule, size === "sm" ? "mb-1" : "mb-2")} />
      <span className={cn("line-clamp-4 font-display leading-[1.08]", stock.ink, titleSize)}>{title}</span>
      {author && size === "lg" && (
        <span className={cn("mt-2 truncate text-[10px]", stock.meta)}>{author}</span>
      )}
    </div>
  );
}
