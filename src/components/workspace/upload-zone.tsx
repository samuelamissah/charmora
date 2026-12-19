"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { LibraryShelf } from "@/components/library-shelf";
import { normalizeLink } from "@/lib/extraction/web";
import { cn } from "@/lib/utils";
import type { ProgressStage } from "@/lib/types";

const ACCEPT =
  ".pdf,.docx,.doc,.txt,.md,.markdown,.epub,.pptx,.html,.htm,.rtf,application/pdf,text/plain,text/markdown,text/html";

const OCR_LANGUAGES = [
  { value: "eng", label: "English" },
  { value: "eng+chi_sim", label: "English + Chinese" },
  { value: "chi_sim", label: "Chinese (Simplified)" },
  { value: "spa", label: "Spanish" },
  { value: "fra", label: "French" },
  { value: "deu", label: "German" },
  { value: "por", label: "Portuguese" },
  { value: "ita", label: "Italian" },
  { value: "jpn", label: "Japanese" },
];

interface UploadZoneProps {
  busy: boolean;
  stage: ProgressStage | null;
  ocrLang: string;
  onOcrLangChange: (value: string) => void;
  onFile: (file: File, options: { ocr: boolean; ocrLang: string }) => void;
  onText: (text: string) => void;
  onLink: (url: string) => void;
}

export function UploadZone({ busy, stage, ocrLang, onOcrLangChange, onFile, onText, onLink }: UploadZoneProps) {
  const [link, setLink] = React.useState("");
  const linkUrl = normalizeLink(link);
  const [dragging, setDragging] = React.useState(false);
  const [ocrEnabled, setOcrEnabled] = React.useState(true);
  const [pasted, setPasted] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const dragDepth = React.useRef(0);

  const handleFiles = React.useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (file) onFile(file, { ocr: ocrEnabled, ocrLang });
    },
    [onFile, ocrEnabled, ocrLang],
  );

  const words = pasted.trim() ? pasted.trim().split(/\s+/).length : 0;

  return (
    <div className="mx-auto w-full max-w-2xl pt-4">
      <h1 className="font-display text-[2.6rem] leading-[1.05] text-plum dark:text-foreground tracking-[-0.01em] sm:text-[3.4rem]">What are we reading?</h1>
      <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
        Open a file, paste some text or a link, or start with one of the free classics below.
      </p>

      <Tabs defaultValue="upload" className="mt-10">
        <TabsList>
          <TabsTrigger value="upload">Open a file</TabsTrigger>
          <TabsTrigger value="paste">Paste text</TabsTrigger>
          <TabsTrigger value="link">Web link</TabsTrigger>
        </TabsList>

        <TabsContent value="upload">
          <div
            role="button"
            tabIndex={0}
            aria-label="Choose a document, or drop one here"
            aria-disabled={busy}
            onClick={() => !busy && inputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !busy) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              dragDepth.current += 1;
              setDragging(true);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={(e) => {
              e.preventDefault();
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (dragDepth.current === 0) setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              dragDepth.current = 0;
              setDragging(false);
              if (!busy) handleFiles(e.dataTransfer.files);
            }}
            className={cn(
              "flex min-h-[260px] cursor-pointer flex-col justify-center border border-dashed px-8 py-12 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              dragging ? "border-primary bg-primary/[0.04]" : "border-input bg-card hover:border-foreground/40",
              busy && "cursor-progress",
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {busy && stage ? (
              <div className="w-full max-w-md" role="status">
                <p className="font-display text-xl">{stage.message}…</p>
                <Progress value={Math.round(stage.progress * 100)} className="mt-4 h-1" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {stage.detail ?? `${Math.round(stage.progress * 100)}%`}
                </p>
              </div>
            ) : (
              <>
                <p className="font-display text-2xl">
                  {dragging ? "Let go to open it." : "Drop a document here, or click to choose one."}
                </p>
                <p className="mt-3 text-sm text-muted-foreground">
                  PDF, Word (.docx, .doc), EPUB, PowerPoint, Markdown, HTML, RTF or plain text.
                </p>
                {stage?.stage === "error" && <p className="mt-4 text-sm text-destructive">{stage.message}</p>}
              </>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-[13px]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={ocrEnabled}
                onChange={(e) => setOcrEnabled(e.target.checked)}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              Read scanned pages with OCR
            </label>
            <Select value={ocrLang} onValueChange={onOcrLangChange} disabled={!ocrEnabled}>
              <SelectTrigger className="h-8 w-[176px] text-[13px]" aria-label="OCR language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OCR_LANGUAGES.map((lang) => (
                  <SelectItem key={lang.value} value={lang.value}>
                    {lang.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">Only kicks in when a PDF page has no text layer.</span>
          </div>
        </TabsContent>

        <TabsContent value="paste">
          <Textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="Paste an article, a chapter, meeting notes…"
            className="min-h-[260px] resize-y font-display text-[17px] leading-relaxed"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {words ? `${words.toLocaleString()} words, about ${Math.max(1, Math.round(words / 160))} min` : "Blank lines separate paragraphs."}
            </p>
            <div className="flex items-center gap-3">
              {pasted && (
                <button type="button" className="link text-sm text-muted-foreground" onClick={() => setPasted("")}>
                  Clear
                </button>
              )}
              <Button size="sm" loading={busy} onClick={() => onText(pasted)} disabled={!pasted.trim()}>
                Read it to me
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="link">
          <form
            className="border border-input bg-card px-5 py-8 sm:px-8"
            onSubmit={(e) => {
              e.preventDefault();
              if (linkUrl) onLink(linkUrl);
            }}
          >
            <label htmlFor="link-input" className="font-display text-2xl">
              Listen to an article
            </label>
            <p className="mt-2 text-sm text-muted-foreground">
              Paste a link to a news story, blog post, essay or PDF. Charmora keeps the article and drops the menus
              and adverts.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Input
                id="link-input"
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder="https://"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                className="h-11 flex-1"
              />
              <Button type="submit" size="lg" disabled={!linkUrl}>
                Read it to me
              </Button>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              The page is fetched by Charmora&apos;s server (your browser can&apos;t fetch other sites itself), then
              read here. Pages behind a sign-in or paywall can&apos;t be read. On Android, install the app and use
              Share → Charmora from any browser.
            </p>
          </form>
        </TabsContent>
      </Tabs>

      <section className="mt-14 border-t border-border pt-8" aria-labelledby="classics-heading">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 id="classics-heading" className="font-display text-2xl">
            Or start with a classic
          </h2>
          <span className="text-xs text-muted-foreground">Free, ready to play</span>
        </div>
        <LibraryShelf compact />
      </section>
    </div>
  );
}
