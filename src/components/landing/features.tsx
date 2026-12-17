export const FEATURES = [
  {
    title: "Human-sounding neural voices",
    body: "Kokoro-82M runs locally through WebGPU or WebAssembly and produces remarkably natural speech — 50+ voices across 9 languages and accents.",
  },
  {
    title: "Any document, cleaned automatically",
    body: "PDF, DOCX, DOC, TXT, Markdown, HTML, EPUB and PPTX are parsed, de-hyphenated and re-flowed into clean paragraphs before a single word is spoken.",
  },
  {
    title: "OCR for scans & photos",
    body: "Scanned PDFs and image-only pages are detected automatically and read with built-in OCR (Tesseract), so nothing goes unheard.",
  },
  {
    title: "Chapters, pages & sections",
    body: "Chamora detects the document outline so you can choose which chapters or pages to convert.",
  },
  {
    title: "Waveform player with live highlight",
    body: "Play, pause, resume, skip back and forward. The sentence and paragraph being read are highlighted in the reading panel in real time.",
  },
  {
    title: "MP3 & WAV export",
    body: "Render the whole document to a single downloadable audiobook file, split into manageable sections and stitched back together seamlessly.",
  },
  {
    title: "Speed & pitch control",
    body: "Fine-tune pace from 0.5× to 2× and shift pitch to match your listening preference — applied per segment without artefacts.",
  },
  {
    title: "Paste text directly",
    body: "No file? Paste or type text straight into the workspace and convert it instantly.",
  },
  {
    title: "Private by architecture",
    body: "Everything runs on your machine. Documents are never uploaded, never stored on a server and never used for training.",
  },
];

export function Features() {
  return (
    <section id="features" className="relative py-24">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            What it does
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Everything you need to listen to anything
          </h2>
          <p className="mt-4 text-muted-foreground">
            A complete conversion pipeline — extraction, OCR, segmentation, synthesis, playback
            and export — with no paywalls anywhere in sight.
          </p>
        </div>

        <div className="mt-14 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ title, body }, i) => (
            <div key={title} className="border-t border-border py-6">
              <p className="mb-2 font-mono text-xs text-primary">0{i + 1}</p>
              <h3 className="font-display text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
