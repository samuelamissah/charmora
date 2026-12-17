import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BrandMark } from "./site-header";

export function CallToAction() {
  return (
    <section className="py-20">
      <div className="container">
        <div className="rounded-lg border border-border bg-card px-8 py-14 text-center sm:px-16">
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Give your documents a voice
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            No sign-up. No credit card. No upload. Just drop a file and press play.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="group">
              <Link href="/app/workspace">
                Open the workspace
                <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/app">
                <ShieldCheck />
                View dashboard
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-secondary/20">
      <div className="container py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <BrandMark />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              A free, private, open-source document-to-audiobook converter. Speech synthesis runs
              entirely on your device.
            </p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              { href: "/app/workspace", label: "Workspace" },
              { href: "/app/voices", label: "Voices" },
              { href: "/app/downloads", label: "Downloads" },
              { href: "/app", label: "Dashboard" },
            ]}
          />
          <FooterColumn
            title="Learn"
            links={[
              { href: "#features", label: "Features" },
              { href: "#how", label: "How it works" },
              { href: "#privacy", label: "Privacy" },
              { href: "#faq", label: "FAQ" },
            ]}
          />
          <FooterColumn
            title="Built with"
            links={[
              { href: "https://huggingface.co/hexgrad/Kokoro-82M", label: "Kokoro-82M" },
              { href: "https://mozilla.github.io/pdf.js/", label: "PDF.js" },
              { href: "https://github.com/tesseract.js", label: "Tesseract.js" },
              { href: "https://nextjs.org", label: "Next.js" },
            ]}
          />
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-6 text-sm text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} Chamora. Released under the MIT license.</p>
          <p className="flex items-center gap-2">
            Open source · runs locally · zero cost
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div>
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
