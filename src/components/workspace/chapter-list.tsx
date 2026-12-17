"use client";

import * as React from "react";
import { CheckSquare, ListTree, Play, Square, Tag } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";
import type { DocumentChapter } from "@/lib/types";

interface ChapterListProps {
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  onPlayChapter: (chapter: DocumentChapter) => void;
}

export function ChapterList({
  selected,
  onToggle,
  onSelectAll,
  onSelectNone,
  onPlayChapter,
}: ChapterListProps) {
  const document = useAppStore((s) => s.document);
  const [query, setQuery] = React.useState("");

  if (!document) return null;

  const chapters = document.chapters.filter((c) =>
    query ? c.title.toLowerCase().includes(query.toLowerCase()) : true,
  );

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ListTree className="h-4 w-4 text-primary" />
          Chapters
          <Badge variant="secondary" className="ml-auto font-normal">
            {selected.size}/{document.chapters.length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-1.5">
          <Button variant="outline" size="sm" className="h-8 flex-1 text-xs" onClick={onSelectAll}>
            <CheckSquare className="h-3.5 w-3.5" />
            All
          </Button>
          <Button variant="outline" size="sm" className="h-8 flex-1 text-xs" onClick={onSelectNone}>
            <Square className="h-3.5 w-3.5" />
            None
          </Button>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter chapters"
          className="h-9 w-full rounded-xl border border-input bg-background/60 px-3 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/50"
        />

        <ScrollArea className="h-[300px]">
          <div className="space-y-1 pr-2">
            {chapters.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">No chapters found.</p>
            )}
            {chapters.map((chapter, i) => {
              const isSelected = selected.has(chapter.id);
              return (
                <div
                  key={chapter.id}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors",
                    isSelected ? "border-primary/40 bg-primary/[0.06]" : "border-border/60 hover:bg-accent/50",
                  )}
                >
                  <button
                    type="button"
                    aria-label={isSelected ? "Deselect chapter" : "Select chapter"}
                    onClick={() => onToggle(chapter.id)}
                    className={cn(
                      "grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40",
                    )}
                  >
                    {isSelected && <Tag className="h-3 w-3" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">
                      <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">
                        {chapter.page ? `p${chapter.page}` : String(i + 1).padStart(2, "0")}
                      </span>
                      {chapter.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {chapter.wordCount.toLocaleString()} words
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayChapter(chapter)}
                    title="Play from here"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground opacity-0 transition-opacity hover:bg-secondary hover:text-primary group-hover:opacity-100"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
