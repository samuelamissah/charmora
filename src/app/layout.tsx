import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";

import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: {
    default: "Chamora — Document audio, made simple",
    template: "%s · Chamora",
  },
  description:
    "Turn PDFs, Word documents, EPUBs, slides and scanned pages into audio on your own device. No account or upload required.",
  keywords: [
    "document to audio",
    "PDF to audiobook",
    "text to speech",
    "free TTS",
    "Kokoro TTS",
    "offline text to speech",
    "EPUB to MP3",
  ],
  authors: [{ name: "Chamora" }],
  openGraph: {
    title: "Chamora — Document audio, made simple",
    description: "Listen to your documents privately, right in your browser.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#080a10" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
      </head>
      <body className="min-h-screen font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          <Toaster
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast:
                  "group rounded-xl border border-border bg-card text-card-foreground shadow-lg",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
