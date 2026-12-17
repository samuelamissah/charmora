import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  {
    q: "Is it really free, or is there a catch?",
    a: "It is genuinely free. Doc2Voice uses Kokoro-82M, an open-source text-to-speech model, and runs it locally in your browser. There is no server doing the work, so there is nothing to bill you for — no subscriptions, credits, trials or character limits.",
  },
  {
    q: "Do my documents get uploaded anywhere?",
    a: "No. Files are read and parsed entirely in your browser using WebAssembly. The only network request the app makes is the one-time download of the speech model and OCR language data from public, open repositories — and those are cached afterwards.",
  },
  {
    q: "What document formats are supported?",
    a: "PDF, DOCX, legacy DOC (best-effort), TXT, Markdown, HTML, EPUB and PPTX. Scanned or image-only PDFs are detected automatically and processed with OCR.",
  },
  {
    q: "How well does it handle long books?",
    a: "Documents are split into sentence-level segments and synthesised on demand with a small read-ahead buffer, so memory stays flat. Exports are streamed through the MP3 encoder in chunks, meaning even multi-hour audiobooks export without running out of memory.",
  },
  {
    q: "Which voices and languages are available?",
    a: "Kokoro ships over fifty voices across American and British English, Spanish, French, Hindi, Italian, Portuguese, Japanese and Mandarin Chinese. Your operating system's built-in voices are also available as an instant fallback.",
  },
  {
    q: "Does it work offline?",
    a: "After the first run, yes. The voice model and OCR data are cached by your browser, so you can keep converting documents with no internet connection.",
  },
  {
    q: "Why is the first conversion slower?",
    a: "The first time you synthesise, your browser downloads the ~80 MB quantised model. This happens once and is cached. Subsequent conversions start almost instantly.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="border-t border-border/60 bg-secondary/20 py-24">
      <div className="container max-w-3xl">
        <div className="text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary">FAQ</p>
          <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Questions, answered
          </h2>
        </div>
        <Accordion type="single" collapsible className="mt-12 rounded-2xl border border-border/70 bg-card px-6">
          {FAQS.map((faq, i) => (
            <AccordionItem key={faq.q} value={`item-${i}`} className={i === FAQS.length - 1 ? "border-b-0" : ""}>
              <AccordionTrigger>{faq.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{faq.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
