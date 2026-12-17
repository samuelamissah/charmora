import Link from "next/link";

import { DocumentCover } from "@/components/document-cover";
import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/wordmark";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    title: "Open a file",
    body: "PDFs, Word documents, EPUBs, slide decks, Markdown, web pages or plain text. Scanned PDFs are read with OCR. Your browser does the parsing, so the file never leaves your machine.",
  },
  {
    title: "Press play",
    body: "A neural voice running on your own computer reads each sentence aloud and marks it as it goes. Click any line to jump there. Your place is kept when you stop.",
  },
  {
    title: "Take it with you",
    body: "Export the whole document, or one file per chapter, as MP3 or WAV for the commute, a long walk or the washing-up.",
  },
];

const SHELF = [
  { title: "Quarterly Strategy Review", format: "pdf" },
  { title: "Thesis, Chapter Four", format: "docx" },
  { title: "Middlemarch", format: "epub" },
  { title: "Onboarding Handbook", format: "pptx" },
];

const FAQS = [
  {
    q: "Is it actually free?",
    a: "Yes. The speech model is open source and runs on your computer, so there's no server to pay for and nothing to charge you. No account, no trial, no character limit.",
  },
  {
    q: "Where do my documents go?",
    a: "Nowhere. They're opened and read inside the browser tab. The only downloads are the voice model and OCR data, fetched once from public repositories and cached. The optional clean-up and summary tools are the exception: they send the chapters you choose to Groq, and say so before you use them.",
  },
  {
    q: "What do clean-up and summary do?",
    a: "Two buttons in the reader. One tidies text pulled out of PDFs and scans: rejoining broken words, fixing OCR typos, dropping page numbers that would otherwise be read out. The other writes a summary meant for listening. Both can be undone.",
  },
  {
    q: "Why is the first play slow?",
    a: "The voice model (about 80 MB) downloads the first time. After that it's cached and starts in a second or two. With WebGPU it's quick; on older machines it uses the CPU and is slower, but still faster than real time.",
  },
  {
    q: "Can it handle a whole book?",
    a: "Yes. Sentences are generated just ahead of where you're listening, and exports are written in pieces, so memory stays flat even for very long books. Exporting a full book does take a while.",
  },
  {
    q: "Which languages?",
    a: "English (American and British), Spanish, French, Hindi, Italian, Portuguese, Japanese and Mandarin with the neural voices. Your operating system's voices cover more, at lower quality.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="bg-plum text-plum-foreground">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5 sm:gap-10 sm:px-8">
          <Link href="/" aria-label="Charmora home">
            <Wordmark />
          </Link>
          <nav className="hidden gap-7 text-sm text-plum-muted md:flex">
            <a href="#how" className="transition-colors hover:text-plum-foreground">
              How it works
            </a>
            <a href="#privacy" className="transition-colors hover:text-plum-foreground">
              Privacy
            </a>
            <a href="#questions" className="transition-colors hover:text-plum-foreground">
              Questions
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="text-plum-muted hover:bg-white/10 hover:text-plum-foreground" />
            <Link href="/app" className="hidden px-2 text-sm text-plum-muted hover:text-plum-foreground sm:block">
              Library
            </Link>
            <Button asChild size="sm" className="bg-gold text-gold-foreground hover:bg-gold/90">
              <Link href="/app/workspace">
                <span className="sm:hidden">Open</span>
                <span className="hidden sm:inline">Open the reader</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Opening */}
        <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 pb-20 pt-12 sm:gap-16 sm:px-8 sm:pb-24 sm:pt-24 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-rise">
            <p className="kicker mb-6 text-plum dark:text-gold">Charmora</p>
            <h1 className="font-display text-[clamp(2.5rem,11vw,4.75rem)] leading-[0.98] tracking-[-0.015em] text-plum dark:text-foreground">
              Every document
              <br />
              has a <em className="text-gold">voice.</em>
            </h1>
            <p className="mt-8 max-w-[33rem] text-[17px] leading-relaxed text-muted-foreground">
              Charmora reads your reports, papers and e-books aloud in a natural voice, so you can get through them on
              a walk or while cooking dinner. It runs in your browser, and your files stay on your computer.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Button asChild size="lg">
                <Link href="/app/workspace">Open a document</Link>
              </Button>
              <Link href="/app/voices" className="link text-[15px] text-plum dark:text-foreground">
                Hear the voices first
              </Link>
            </div>
            <p className="mt-7 text-sm text-muted-foreground">Free · No account · Works offline after the first visit</p>
          </div>

          {/* The product, as it looks */}
          <figure className="animate-rise [animation-delay:120ms]">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-[0_30px_60px_-30px_rgba(84,43,70,0.35)]">
              <div className="flex gap-6 border-b border-border p-6 sm:p-8">
                <DocumentCover title="Walden" format="epub" author="H. D. Thoreau" size="md" />
                <div className="min-w-0 self-end">
                  <p className="kicker">Chapter 2</p>
                  <p className="mt-1 font-display text-2xl leading-tight text-plum dark:text-foreground">
                    Where I Lived, and What I Lived For
                  </p>
                </div>
              </div>
              <div className="px-6 py-6 font-reading text-[16.5px] leading-[1.75] text-foreground/85 sm:px-8">
                I went to the woods because I wished to live deliberately, to front only the essential facts of life, and
                see if I could not learn what it had to teach,{" "}
                <span className="reading-mark rounded-[2px] text-foreground">
                  and not, when I came to die, discover that I had not lived.
                </span>
              </div>
              <div className="flex items-center gap-4 bg-plum px-6 py-4 text-plum-foreground sm:px-8">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground">
                  <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
                    <rect x="2" y="1.5" width="2.6" height="9" rx="0.6" fill="currentColor" />
                    <rect x="7.4" y="1.5" width="2.6" height="9" rx="0.6" fill="currentColor" />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="block h-[3px] overflow-hidden rounded-full bg-white/15">
                    <span className="block h-full w-[38%] rounded-full bg-gold" />
                  </span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-plum-muted">14:02 / 37:40</span>
              </div>
            </div>
            <figcaption className="mt-3 text-xs text-muted-foreground">
              The sentence being spoken is marked as it&apos;s read. Text: Henry David Thoreau, 1854.
            </figcaption>
          </figure>
        </section>

        {/* How it works, on plum */}
        <section id="how" className="bg-plum text-plum-foreground">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
            <div className="grid gap-14 lg:grid-cols-[1fr_2fr]">
              <h2 className="font-display text-[clamp(2rem,7vw,2.6rem)] leading-[1.05]">
                From file to
                <br />
                <em className="text-gold">listening</em> in a minute.
              </h2>
              <ol className="grid gap-12 sm:grid-cols-3 sm:gap-10">
                {STEPS.map((step, i) => (
                  <li key={step.title} className="border-t border-white/15 pt-6">
                    <span className="font-display text-[2.5rem] leading-none text-gold">0{i + 1}</span>
                    <h3 className="mt-4 text-[15px] font-medium">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-plum-muted">{step.body}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-20 flex flex-wrap items-end gap-6 border-t border-white/15 pt-10">
              {SHELF.map((item, i) => (
                <div
                  key={item.title}
                  className="transition-transform duration-300 hover:-translate-y-1.5"
                  style={{ marginTop: i % 2 ? 18 : 0 }}
                >
                  <DocumentCover title={item.title} format={item.format} size="md" />
                </div>
              ))}
              <p className="max-w-xs pb-1 text-sm leading-relaxed text-plum-muted sm:ml-6">
                Reports, theses, novels, slide decks. Whatever is waiting in your downloads folder.
              </p>
            </div>
          </div>
        </section>

        {/* Privacy */}
        <section id="privacy">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="font-display text-[clamp(2rem,7vw,2.6rem)] leading-[1.05] text-plum dark:text-foreground">
              Your files
              <br />
              stay yours.
            </h2>
            <div className="max-w-2xl space-y-5 text-[16px] leading-relaxed">
              <p>
                Most text-to-speech sites upload your document to a server, convert it there and keep a copy for as
                long as their terms allow. Charmora doesn&apos;t, because it doesn&apos;t need to. The voice model is
                small enough to run in a browser tab.
              </p>
              <p className="text-muted-foreground">
                What&apos;s saved is saved in your browser: the document you have open, where you stopped, your
                settings and a list of what you exported. Clearing your browser data removes all of it.
              </p>
              <p className="text-muted-foreground">
                The one exception is optional. Clean-up and summaries send the chapters you pick to Groq, and say so right next
                to the button.
              </p>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" className="border-t border-border">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="font-display text-[clamp(2rem,7vw,2.6rem)] leading-[1.05] text-plum dark:text-foreground">Questions</h2>
            <div className="max-w-2xl divide-y divide-border border-y border-border">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-6 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-xl leading-none text-gold transition-transform duration-300 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-card">
          <div className="mx-auto max-w-[1200px] px-5 py-24 text-center sm:px-8">
            <p className="mx-auto max-w-3xl font-display text-[clamp(1.85rem,6.5vw,3.2rem)] leading-[1.1] text-plum dark:text-foreground">
              That report you&apos;ve had open in a tab for three weeks? <em className="text-gold">Listen to it</em>{" "}
              this afternoon.
            </p>
            <Button asChild size="lg" className="mt-10">
              <Link href="/app/workspace">Open a document</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="bg-plum text-plum-foreground">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-10 gap-y-4 px-5 py-10 text-xs text-plum-muted sm:px-8">
          <Wordmark className="text-plum-foreground" />
          <span>Every document has a voice.</span>
          <span className="sm:ml-auto">Speech by Kokoro-82M (Apache 2.0) · OCR by Tesseract</span>
        </div>
      </footer>
    </div>
  );
}
