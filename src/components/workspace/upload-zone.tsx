"use client";

import * as React from "react";
import {
  ClipboardType,
  FileText,
  FolderOpen,
  Loader2,
  ScanText,
  Sparkles,
  UploadCloud,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const FORMAT_CHIPS = ["PDF", "DOCX", "DOC", "TXT", "MD", "EPUB", "PPTX", "HTML", "RTF"];

interface UploadZoneProps {
  busy: boolean;
  stage: ProgressStage | null;
  ocrLang: string;
  onOcrLangChange: (value: string) => void;
  onFile: (file: File, options: { ocr: boolean; ocrLang: string }) => void;
  onText: (text: string) => void;
}

export function UploadZone({
  busy,
  stage,
  ocrLang,
  onOcrLangChange,
  onFile,
  onText,
}: UploadZoneProps) {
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

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-6 text-center">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          Convert a document to audio
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Everything is processed locally. Your files never leave this device.
        </p>
      </div>

      <Tabs defaultValue="upload">
        <div className="flex justify-center">
          <TabsList>
            <TabsTrigger value="upload">
              <UploadCloud className="h-4 w-4" /> Upload file
            </TabsTrigger>
            <TabsTrigger value="paste">
              <ClipboardType className="h-4 w-4" /> Paste text
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="upload">
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload a document"
            onClick={() => !busy && inputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !busy) inputRef.current?.click();
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              dragDepth.current += 1;
              setDragging(true);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={(e) => {
              e.preventDefault();
              dragDepth.current -= 1;
              if (dragDepth.current <= 0) setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              dragDepth.current = 0;
              setDragging(false);
              if (!busy) handleFiles(e.dataTransfer.files);
            }}
            className={cn(
              "group relative flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-8 py-14 text-center transition-all duration-300",
              dragging
                ? "border-primary bg-primary/5 scale-[1.01]"
                : "border-border bg-card/60 hover:border-primary/50 hover:bg-card",
              busy && "pointer-events-none opacity-70",
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />

            <div
              className={cn(
                "mb-5 grid h-16 w-16 place-items-center rounded-2xl transition-all duration-300",
                dragging
                  ? "bg-primary text-primary-foreground scale-110"
                  : "bg-accent text-primary group-hover:scale-105",
              )}
            >
              {busy ? <Loader2 className="h-7 w-7 animate-spin" /> : <UploadCloud className="h-7 w-7" />}
            </div>

            {busy && stage ? (
              <div className="w-full max-w-sm">
                <p className="font-display text-sm font-semibold">{stage.message}</p>
                <Progress value={Math.round(stage.progress * 100)} className="mt-3" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {stage.detail ?? `${Math.round(stage.progress * 100)}%`}
                </p>
              </div>
            ) : (
              <>
                <p className="font-display text-base font-semibold">
                  Drop your document here
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  or <span className="text-primary underline underline-offset-4">browse files</span>
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                  {FORMAT_CHIPS.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <ScanText className="h-4 w-4 text-primary" />
              <div>
                <Label htmlFor="ocr-toggle" className="text-[13px]">
                  OCR for scans
                </Label>
                <p className="text-xs text-muted-foreground">
                  Automatically read image-only PDFs
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                id="ocr-toggle"
                type="button"
                onClick={() => setOcrEnabled((v) => !v)}
                className={cn(
                  "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                  ocrEnabled ? "bg-primary" : "bg-input",
                )}
                aria-pressed={ocrEnabled}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
                    ocrEnabled ? "left-[22px]" : "left-0.5",
                  )}
                />
              </button>
              <Select value={ocrLang} onValueChange={onOcrLangChange} disabled={!ocrEnabled}>
                <SelectTrigger className="h-9 w-[168px] text-[13px]">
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
            </div>
          </div>
        </TabsContent>

        <TabsContent value="paste">
          <div className="rounded-3xl border border-border/70 bg-card/60 p-5">
            <Textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="Paste an article, a chapter, notes — anything you'd like to hear read aloud…"
              className="min-h-[220px] resize-y bg-background/60"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {pasted.trim() ? `${pasted.trim().split(/\s+/).length.toLocaleString()} words` : "No text yet"}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setPasted("")} disabled={!pasted}>
                  Clear
                </Button>
                <Button
                  variant="gradient"
                  size="sm"
                  loading={busy}
                  onClick={() => onText(pasted)}
                  disabled={!pasted.trim()}
                >
                  <Sparkles />
                  Convert to audio
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="gap-1.5">
          <FileText className="h-3 w-3" /> 9 formats
        </Badge>
        <Badge variant="outline" className="gap-1.5">
          <FolderOpen className="h-3 w-3" /> No size limit
        </Badge>
        <Badge variant="outline" className="gap-1.5 text-emerald-600 dark:text-emerald-400">
          <Sparkles className="h-3 w-3" /> Always free
        </Badge>
      </div>
    </div>
  );
}
