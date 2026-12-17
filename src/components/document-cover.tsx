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
  /** Real cover (first PDF page or EPUB cover). Falls back to a typeset cover. */
  image?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function DocumentCover({ title, format, author, image, size = "md", className }: DocumentCoverProps) {
  const stock = STOCKS[hash(title) % STOCKS.length];
  const dims = {
    sm: "h-12 w-9 p-1.5",
    md: "h-[132px] w-[96px] p-2.5",
    lg: "h-[220px] w-[160px] p-4",
    xl: "aspect-[8/11] w-[min(62vw,300px,38vh)] p-6",
  }[size];
  const titleSize = {
    sm: "text-[5px]",
    md: "text-[12px]",
    lg: "text-[19px]",
    xl: "text-[clamp(20px,3.2vh,32px)]",
  }[size];
  const big = size === "lg" || size === "xl";

  return (
    <div
      aria-hidden
      className={cn(
        "relative flex shrink-0 flex-col overflow-hidden rounded-[3px]",
        size === "xl"
          ? "rounded-[5px] shadow-[0_2px_4px_rgba(0,0,0,0.2),0_40px_80px_-30px_rgba(0,0,0,0.6)]"
          : "shadow-[0_1px_2px_rgba(42,22,34,0.18),0_8px_20px_-10px_rgba(42,22,34,0.45)]",
        stock.bg,
        dims,
        className,
      )}
    >
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="absolute inset-0 h-full w-full bg-white object-cover object-top" />
      )}
      {/* spine shading */}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[6%] bg-black/15" />
      <span className="pointer-events-none absolute inset-y-0 left-[6%] w-px bg-white/10" />

      {!image && size !== "sm" && (
        <span className={cn("font-mono uppercase tracking-[0.18em]", stock.meta, big ? "text-[10px]" : "text-[6.5px]")}>
          {format}
        </span>
      )}
      {!image && (
        <>
          <span className={cn("mt-auto block h-px w-1/3", stock.rule, size === "sm" ? "mb-1" : "mb-2")} />
          <span className={cn("line-clamp-4 font-display leading-[1.08]", stock.ink, titleSize)}>{title}</span>
        </>
      )}
      {!image && author && big && (
        <span className={cn("mt-2 truncate", size === "xl" ? "text-[13px]" : "text-[10px]", stock.meta)}>{author}</span>
      )}
    </div>
  );
}
