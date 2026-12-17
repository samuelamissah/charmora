"use client";

import * as React from "react";
import { toast } from "sonner";

import { documentFromText, extractDocument, isSupportedFile } from "@/lib/extraction";
import { useAppStore } from "@/lib/store/app-store";
import type { ProgressStage } from "@/lib/types";

export interface IngestOptions {
  ocr?: boolean;
  ocrLang?: string;
}

export function useDocumentIngest() {
  const setDocument = useAppStore((s) => s.setDocument);
  const [stage, setStage] = React.useState<ProgressStage | null>(null);
  const [busy, setBusy] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);

  const ingestFile = React.useCallback(
    async (file: File, options: IngestOptions = {}) => {
      const { ocr = true, ocrLang = "eng" } = options;
      if (!isSupportedFile(file)) {
        const message = `"${file.name}" is not a supported document type.`;
        setStage({ stage: "error", message, progress: 0 });
        toast.error(message);
        return;
      }
      if (file.size === 0) {
        const message = `"${file.name}" is empty.`;
        setStage({ stage: "error", message, progress: 0 });
        toast.error(message);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setStage({ stage: "extract", message: `Reading ${file.name}`, progress: 0 });

      try {
        const doc = await extractDocument(file, {
          ocr,
          ocrLang,
          onProgress: ({ message, progress, detail }) =>
            setStage({ stage: "extract", message, progress, detail }),
        });
        if (controller.signal.aborted) return;
        setStage({ stage: "segment", message: "Building speech segments", progress: 0.95 });
        const segments = (await import("@/lib/extraction")).buildSegments(doc.blocks, doc.chapters);
        setDocument(doc, segments);
        setStage({ stage: "done", message: "Ready to narrate", progress: 1 });
        if (doc.usedOcr) {
          toast.success(`OCR complete — ${doc.chapters.length} chapters detected`, {
            description: "This document was a scan and has been read with OCR.",
          });
        } else {
          toast.success(`Loaded "${doc.name}"`, {
            description: `${doc.wordCount.toLocaleString()} words · ${doc.chapters.length} chapters`,
          });
        }
        doc.warnings.slice(0, 2).forEach((warning) => toast.warning(warning));
      } catch (error) {
        const message = (error as Error).message || "Failed to read this document.";
        setStage({ stage: "error", message, progress: 0 });
        toast.error(message);
      } finally {
        setBusy(false);
      }
    },
    [setDocument],
  );

  const ingestText = React.useCallback(
    async (text: string, name = "Pasted text") => {
      if (!text.trim()) {
        toast.error("Nothing to read — paste some text first.");
        return;
      }
      setBusy(true);
      setStage({ stage: "extract", message: "Preparing pasted text", progress: 0.4 });
      try {
        const doc = documentFromText(text, name);
        const segments = (await import("@/lib/extraction")).buildSegments(doc.blocks, doc.chapters);
        setDocument(doc, segments);
        setStage({ stage: "done", message: "Ready to narrate", progress: 1 });
        toast.success("Text ready to narrate", {
          description: `${doc.wordCount.toLocaleString()} words · ${segments.length} sentences`,
        });
      } catch (error) {
        const message = (error as Error).message || "Could not parse that text.";
        setStage({ stage: "error", message, progress: 0 });
        toast.error(message);
      } finally {
        setBusy(false);
      }
    },
    [setDocument],
  );

  const cancel = React.useCallback(() => {
    abortRef.current?.abort();
    setBusy(false);
    setStage(null);
  }, []);

  const reset = React.useCallback(() => setStage(null), []);

  return { ingestFile, ingestText, stage, busy, cancel, reset };
}
