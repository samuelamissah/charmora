const POINTS = [
  {
    title: "Genuinely free, forever",
    body: "No subscriptions, no credits, no per-character pricing. The speech model is open-source and executes on your hardware, so there is no meter running.",
  },
  {
    title: "Nothing is uploaded",
    body: "Files are parsed in the browser. There is no server-side processing step and no document storage — closing the tab leaves no trace.",
  },
  {
    title: "Your machine does the work",
    body: "Synthesis runs in a Web Worker using WebGPU when available and WebAssembly everywhere else. The interface never freezes, even on long books.",
  },
  {
    title: "No accounts, no tracking",
    body: "There is nothing to sign up for. Reading progress and download history live in your browser's local storage — and nowhere else.",
  },
  {
    title: "Works offline after setup",
    body: "Once the voice model and OCR data are cached by your browser, conversions keep working with no connection at all.",
  },
  {
    title: "No artificial limits",
    body: "Convert a 900-page textbook or a 40-hour audiobook. Long documents are streamed in sections so memory stays flat.",
  },
];

export function Privacy() {
  return (
    <section id="privacy" className="relative py-24">
      <div className="container">
        <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Zero cost · Zero cloud
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Premium results without a premium invoice
            </h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Commercial text-to-speech is billed by the character and processes your documents on
              someone else&apos;s servers. Chamora keeps the work in your browser, so the text
              never leaves your device and there is no bill.
            </p>
            <div className="mt-8 overflow-hidden rounded-2xl border border-border/70 bg-card">
              <div className="grid grid-cols-3 divide-x divide-border text-center">
                <div className="p-5">
                  <p className="font-display text-2xl font-extrabold text-primary">$0</p>
                  <p className="mt-1 text-xs text-muted-foreground">Cost per conversion</p>
                </div>
                <div className="p-5">
                  <p className="font-display text-2xl font-extrabold text-primary">0</p>
                  <p className="mt-1 text-xs text-muted-foreground">API keys required</p>
                </div>
                <div className="p-5">
                  <p className="font-display text-2xl font-extrabold text-primary">∞</p>
                  <p className="mt-1 text-xs text-muted-foreground">Minutes to generate</p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {POINTS.map(({ title, body }, i) => (
              <div key={title} className="border-t border-border py-4">
                <p className="mb-2 font-mono text-xs text-primary">0{i + 1}</p>
                <h3 className="font-display text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
