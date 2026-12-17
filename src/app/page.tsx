import Link from "next/link";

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
    body: "Each sentence is spoken by a neural voice running on your own computer and highlighted as it's read. Click any sentence to jump there. Your place is saved when you stop.",
  },
  {
    title: "Take it with you",
    body: "Export the whole thing, or one file per chapter, as MP3 or WAV for a walk, a commute or the washing-up.",
  },
];

const FAQS = [
  {
    q: "Is it actually free?",
    a: "Yes. The speech model is open source and runs on your computer, so there's no server for us to pay for and nothing to charge you. No account, no trial, no character limit.",
  },
  {
    q: "Where do my documents go?",
    a: "Nowhere. They're opened and read inside the browser tab. The only downloads are the voice model and OCR data, fetched once from public repositories and then cached. The optional AI tools are the exception: they send the chapters you choose to Groq, and they tell you so before you use them.",
  },
  {
    q: "What are the AI tools?",
    a: "Two buttons in the workspace. One tidies text extracted from PDFs and scans: rejoining broken words, fixing OCR typos, dropping page numbers that would otherwise be read out. The other writes a summary meant to be listened to. Both use Groq's free API and both can be undone.",
  },
  {
    q: "Why is the first play slow?",
    a: "The voice model (about 80 MB) downloads the first time. After that it's cached and starts in a second or two. On a computer with WebGPU it's quick; on older machines it uses the CPU and is slower, but still faster than real time.",
  },
  {
    q: "Can it handle a whole book?",
    a: "Yes. Sentences are generated a few at a time just ahead of where you're listening, and exports are written in pieces, so memory stays flat even for very long books. Exporting a full book does take a while.",
  },
  {
    q: "Which languages?",
    a: "English (American and British), Spanish, French, Hindi, Italian, Portuguese, Japanese and Mandarin with the neural voices. Your operating system's own voices cover more, at lower quality.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-8 px-5 sm:px-8">
          <Link href="/" aria-label="Chamora home">
            <Wordmark />
          </Link>
          <nav className="hidden gap-6 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">
              How it works
            </a>
            <a href="#privacy" className="hover:text-foreground">
              Privacy
            </a>
            <a href="#questions" className="hover:text-foreground">
              Questions
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link href="/app" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:block">
              Library
            </Link>
            <Button asChild size="sm">
              <Link href="/app/workspace">Open the reader</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Opening */}
        <section className="mx-auto grid max-w-[1180px] gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <div>
            <h1 className="font-display text-[2.9rem] font-medium leading-[1.02] tracking-[-0.02em] sm:text-[4.2rem]">
              For the reading you never quite get to.
            </h1>
            <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
              Chamora reads your PDFs, papers and e-books aloud in a natural voice, so you can get through them on a
              walk or while cooking dinner. It runs in your browser, and your files stay on your computer.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Button asChild size="lg">
                <Link href="/app/workspace">Open a document</Link>
              </Button>
              <Link href="/app/voices" className="link text-[15px]">
                Hear the voices first
              </Link>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">Free. No account. Works offline after the first visit.</p>
          </div>

          {/* A page being read, as it looks in the app */}
          <figure className="self-center">
            <div className="border border-border bg-card px-7 py-8 sm:px-10 sm:py-10">
              <p className="kicker">Walden · Chapter 2</p>
              <div className="mt-5 space-y-4 font-display text-[18px] leading-[1.7] text-foreground/85">
                <p>
                  I went to the woods because I wished to live deliberately, to front only the essential facts of life,
                  and see if I could not learn what it had to teach,{" "}
                  <span className="reading-mark text-foreground">
                    and not, when I came to die, discover that I had not lived.
                  </span>{" "}
                  I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation,
                  unless it was quite necessary.
                </p>
              </div>
              <div className="mt-8 flex items-center gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-foreground text-background">
                  <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
                    <rect x="2" y="1.5" width="2.6" height="9" fill="currentColor" />
                    <rect x="7.4" y="1.5" width="2.6" height="9" fill="currentColor" />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="block h-[2px] bg-border">
                    <span className="block h-full w-[38%] bg-primary" />
                  </span>
                </span>
                <span className="font-mono tabular-nums">14:02 / 37:40</span>
              </div>
            </div>
            <figcaption className="mt-3 text-xs text-muted-foreground">
              The sentence being spoken is marked as it&apos;s read. Henry David Thoreau, 1854.
            </figcaption>
          </figure>
        </section>

        {/* How it works */}
        <section id="how" className="border-t border-border">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="font-display text-3xl font-medium tracking-tight">How it works</h2>
            <ol className="grid gap-10 sm:grid-cols-3 sm:gap-8">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span className="font-display text-4xl text-primary">{i + 1}</span>
                  <h3 className="mt-3 text-[15px] font-medium">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Privacy */}
        <section id="privacy" className="border-t border-border bg-card">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="font-display text-3xl font-medium tracking-tight">Your files stay yours</h2>
            <div className="max-w-2xl space-y-5 text-[15px] leading-relaxed">
              <p>
                Most text-to-speech sites upload your document to a server, convert it there and keep a copy for some
                period their terms describe. Chamora doesn&apos;t, because it doesn&apos;t have to. The voice model is
                small enough to run in a browser tab.
              </p>
              <p className="text-muted-foreground">
                What&apos;s stored is stored in your browser: the document you have open, where you stopped, your
                settings and a list of the files you exported. Clearing your browser data removes all of it.
              </p>
              <p className="text-muted-foreground">
                The one exception is optional. The AI tools (tidy-up and summaries) send the chapters you pick to Groq
                and say so right next to the button.
              </p>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" className="border-t border-border">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="font-display text-3xl font-medium tracking-tight">Questions</h2>
            <div className="max-w-2xl divide-y divide-border border-y border-border">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-6 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="font-mono text-muted-foreground transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8">
            <p className="max-w-3xl font-display text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
              That report you&apos;ve had open in a tab for three weeks? Listen to it this afternoon.
            </p>
            <Button asChild size="lg" className="mt-9">
              <Link href="/app/workspace">Open a document</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-xs text-muted-foreground sm:px-8">
          <Wordmark className="[&_span]:text-lg" />
          <span>Speech by Kokoro-82M (Apache 2.0). OCR by Tesseract.</span>
          <span className="sm:ml-auto">Made to be read, and listened to.</span>
        </div>
      </footer>
    </div>
  );
}
