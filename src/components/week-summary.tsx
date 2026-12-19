"use client";

import { useStatsStore, weekSummary } from "@/lib/store/stats-store";
import { cn } from "@/lib/utils";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

function hoursAndMinutes(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** A quiet line about this week's listening, with a small bar per day. */
export function WeekSummary() {
  const days = useStatsStore((s) => s.days);
  const finished = useStatsStore((s) => s.finished);
  const { week, total, booksFinished } = weekSummary(days, finished);
  const max = Math.max(...week.map((d) => d.seconds), 1);
  const today = new Date().toDateString();

  return (
    <div className="flex flex-wrap items-end justify-between gap-6 border-y border-border py-6">
      <div className="min-w-0">
        <p className="kicker">This week</p>
        <p className="mt-2 font-display text-[clamp(1.5rem,5vw,1.9rem)] leading-tight text-plum dark:text-foreground">
          {total < 60 ? "Nothing yet" : `${hoursAndMinutes(total)} listened`}
          {booksFinished > 0 && (
            <span className="text-muted-foreground">
              {" "}
              · {booksFinished} {booksFinished === 1 ? "book" : "books"} finished
            </span>
          )}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {total < 60 ? "Press play on something and it'll show up here." : "Kept in this browser, for you alone."}
        </p>
      </div>
      <div className="flex items-end gap-2" aria-hidden>
        {week.map((day, i) => (
          <div key={day.key} className="flex flex-col items-center gap-1.5">
            <div className="flex h-12 w-3 items-end overflow-hidden rounded-[2px] bg-border/60">
              <div
                className={cn("w-full rounded-[2px]", day.date.toDateString() === today ? "bg-gold" : "bg-plum/70 dark:bg-gold/60")}
                style={{ height: day.seconds ? `${Math.max(8, (day.seconds / max) * 100)}%` : 0 }}
              />
            </div>
            <span
              className={cn(
                "text-[10px]",
                day.date.toDateString() === today ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {DAYS[i]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
