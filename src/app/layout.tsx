import type { Metadata, Viewport } from "next";
import { DM_Sans, DM_Serif_Display, IBM_Plex_Mono, Literata } from "next/font/google";
import { Toaster } from "sonner";

import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerRegistration } from "@/components/pwa";

const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-dm-serif",
  display: "swap",
});
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});
const literata = Literata({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-literata",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Charmora: every document has a voice",
    template: "%s · Charmora",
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
  authors: [{ name: "Charmora" }],
  openGraph: {
    title: "Charmora: every document has a voice",
    description: "Listen to your documents privately, right in your browser.",
    type: "website",
  },
  robots: { index: true, follow: true },
  applicationName: "Charmora",
  appleWebApp: {
    capable: true,
    title: "Charmora",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#542b46" },
    { media: "(prefers-color-scheme: dark)", color: "#2e1a27" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${dmSerif.variable} ${dmSans.variable} ${literata.variable} ${plexMono.variable}`}
    >
      <body className="min-h-screen font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          <ServiceWorkerRegistration />
          <Toaster
            position="top-center"
            offset={80}
            toastOptions={{
              classNames: {
                toast:
                  "group rounded border border-border bg-card font-sans text-card-foreground shadow-md",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
