const STEPS = [
  {
    title: "Drop your document",
    body: "Drag & drop or pick a file. Nothing is uploaded — it is read straight from your disk into memory.",
  },
  {
    title: "Text is extracted & cleaned",
    body: "We rebuild paragraphs, headings and chapters, and run OCR automatically when a PDF turns out to be a scan.",
  },
  {
    title: "Pick your voice",
    body: "Choose from 50+ neural voices, adjust speed and pitch, then select the chapters you want to hear.",
  },
  {
    title: "Listen or download",
    body: "Stream with live sentence highlighting, or render the full audiobook to MP3/WAV in one click.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative border-y border-border/60 bg-secondary/30 py-24">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Workflow
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            From file to audiobook in four steps
          </h2>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ title, body }, i) => (
            <div key={title} className="relative">
              <div className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card font-mono text-xs text-primary">
                0{i + 1}
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
