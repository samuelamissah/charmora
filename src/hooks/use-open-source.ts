"use client";

/**
 * Opening things that aren't a file on disk: a book from the free library,
 * or a web link (pasted, or shared to the installed app from another app).
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { buildSegments } from "@/lib/extraction/segment";
import { useAppStore } from "@/lib/store/app-store";
import { libraryBook } from "@/lib/library/catalog";

export function useOpenSource() {
  const router = useRouter();
  const [busy, setBusy] = React.useState<null | { kind: "book"; slug: string } | { kind: "link"; message: string }>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const openBook = React.useCallback(
    async (slug: string, options: { navigate?: boolean; quiet?: boolean } = {}) => {
      const { navigate = true, quiet = false } = options;
      const current = useAppStore.getState().document;
      if (current?.id === `library-${slug}`) {
        if (navigate) router.push("/app/workspace");
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy({ kind: "book", slug });
      try {
        const { loadLibraryBook } = await import("@/lib/library/load");
        const doc = await loadLibraryBook(slug, controller.signal);
        useAppStore.getState().setDocument(doc, buildSegments(doc.blocks, doc.chapters));
        if (navigate) router.push("/app/workspace");
        const saved = useAppStore.getState().readingProgress[doc.id];
        if (!quiet) {
          toast(saved && saved.ratio > 0 ? `Welcome back to ${libraryBook(slug)?.title ?? doc.name}` : `${doc.name} is ready`, {
            description: saved && saved.ratio > 0 ? "It picks up where you stopped." : "Press play when you are.",
          });
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") toast.error((error as Error).message);
      } finally {
        if (abortRef.current === controller) setBusy(null);
      }
    },
    [router],
  );

  const openLink = React.useCallback(
    async (url: string, options: { navigate?: boolean } = {}) => {
      const { navigate = true } = options;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy({ kind: "link", message: "Fetching the page" });
      try {
        const { articleFromHtml, fetchLink } = await import("@/lib/extraction/web");
        const fetched = await fetchLink(url, controller.signal);
        let doc;
        if (fetched.kind === "file") {
          setBusy({ kind: "link", message: `Reading ${fetched.file.name}` });
          const { extractDocument } = await import("@/lib/extraction");
          doc = await extractDocument(fetched.file, { ocr: true });
        } else {
          setBusy({ kind: "link", message: "Finding the article" });
          doc = await articleFromHtml(fetched.html, fetched.url);
        }
        if (controller.signal.aborted) return;
        useAppStore.getState().setDocument(doc, buildSegments(doc.blocks, doc.chapters));
        if (navigate) router.push("/app/workspace");
        toast.success(`Ready: ${doc.metadata.title || doc.name}`, {
          description: `${doc.wordCount.toLocaleString()} words · about ${Math.max(1, Math.round(doc.wordCount / 160))} min`,
        });
      } catch (error) {
        if ((error as Error).name !== "AbortError") toast.error("Couldn't read that link", { description: (error as Error).message });
      } finally {
        if (abortRef.current === controller) setBusy(null);
      }
    },
    [router],
  );

  const cancel = React.useCallback(() => {
    abortRef.current?.abort();
    setBusy(null);
  }, []);

  return { openBook, openLink, busy, cancel };
}
