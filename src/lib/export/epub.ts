/**
 * Builds a read-along EPUB 3: the text, the narration (one MP3 per chapter),
 * and Media Overlays (SMIL) that tie every sentence to its moment in the audio,
 * so readers such as Thorium highlight each sentence as it's spoken.
 * Readers without read-along still show a clean, well-set book.
 */
import JSZip from "jszip";

export interface ReadAlongSentence {
  id: string;
  text: string;
  /** Seconds from the start of the chapter's audio. */
  begin: number;
  end: number;
}

export interface ReadAlongBlock {
  kind: "heading" | "paragraph" | "quote" | "list";
  sentences: ReadAlongSentence[];
}

export interface ReadAlongChapter {
  title: string;
  blocks: ReadAlongBlock[];
  audio: Blob;
  duration: number;
}

export interface ReadAlongBook {
  title: string;
  author?: string;
  language?: string;
  narrator?: string;
  cover: Blob;
  chapters: ReadAlongChapter[];
}

const ACTIVE_CLASS = "-epub-media-overlay-active";

export async function buildReadAlongEpub(book: ReadAlongBook): Promise<Blob> {
  const zip = new JSZip();
  // Must be the first entry and stored uncompressed.
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,
  );

  const lang = book.language ?? "en";
  const oebps = zip.folder("OEBPS")!;
  oebps.file("style.css", STYLESHEET);
  oebps.file("images/cover.jpg", book.cover, { compression: "STORE" });
  oebps.file("cover.xhtml", page(lang, book.title, `<section class="cover" epub:type="cover"><img src="images/cover.jpg" alt="${esc(book.title)}"/></section>`));

  const total = book.chapters.reduce((sum, c) => sum + c.duration, 0);
  const manifest: string[] = [];
  const spine: string[] = [`<itemref idref="cover" linear="yes"/>`];
  const durations: string[] = [];
  const navItems: string[] = [];

  book.chapters.forEach((chapter, i) => {
    const n = String(i + 1).padStart(3, "0");
    const xhtml = `chapter-${n}.xhtml`;
    const smil = `chapter-${n}.smil`;
    const audio = `audio/chapter-${n}.mp3`;

    const body = chapter.blocks
      .map((block) => {
        const inner = block.sentences.map((s) => `<span id="${s.id}">${esc(s.text)}</span>`).join(" ");
        if (block.kind === "heading") return `<h2>${inner}</h2>`;
        if (block.kind === "quote") return `<blockquote><p>${inner}</p></blockquote>`;
        return `<p>${inner}</p>`;
      })
      .join("\n");
    oebps.file(xhtml, page(lang, chapter.title, `<section epub:type="chapter">\n${body}\n</section>`));

    const pars = chapter.blocks
      .flatMap((b) => b.sentences)
      .map(
        (s) =>
          `<par id="p-${s.id}"><text src="${xhtml}#${s.id}"/><audio src="${audio}" clipBegin="${clock(s.begin)}" clipEnd="${clock(s.end)}"/></par>`,
      )
      .join("\n      ");
    oebps.file(
      smil,
      `<?xml version="1.0" encoding="UTF-8"?>
<smil xmlns="http://www.w3.org/ns/SMIL" xmlns:epub="http://www.idpf.org/2007/ops" version="3.0">
  <body>
    <seq id="seq-${n}" epub:textref="${xhtml}" epub:type="chapter">
      ${pars}
    </seq>
  </body>
</smil>`,
    );
    oebps.file(audio, chapter.audio, { compression: "STORE" });

    manifest.push(
      `<item id="c${n}" href="${xhtml}" media-type="application/xhtml+xml" media-overlay="mo${n}"/>`,
      `<item id="mo${n}" href="${smil}" media-type="application/smil+xml"/>`,
      `<item id="a${n}" href="${audio}" media-type="audio/mpeg"/>`,
    );
    spine.push(`<itemref idref="c${n}"/>`);
    durations.push(`<meta property="media:duration" refines="#mo${n}">${clock(chapter.duration)}</meta>`);
    navItems.push(`<li><a href="${xhtml}">${esc(chapter.title)}</a></li>`);
  });

  oebps.file(
    "nav.xhtml",
    page(
      lang,
      "Contents",
      `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>\n${navItems.join("\n")}\n</ol></nav>`,
    ),
  );

  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  oebps.file(
    "package.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:${uuid()}</dc:identifier>
    <dc:title>${esc(book.title)}</dc:title>
    ${book.author ? `<dc:creator>${esc(book.author)}</dc:creator>` : ""}
    <dc:language>${lang}</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
    <meta name="cover" content="cover-image"/>
    ${book.narrator ? `<meta property="media:narrator">${esc(book.narrator)}</meta>` : ""}
    <meta property="media:active-class">${ACTIVE_CLASS}</meta>
    <meta property="media:duration">${clock(total)}</meta>
    ${durations.join("\n    ")}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
    <item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
    ${manifest.join("\n    ")}
  </manifest>
  <spine>
    ${spine.join("\n    ")}
  </spine>
</package>`,
  );

  return zip.generateAsync({ type: "blob", mimeType: "application/epub+zip", compression: "DEFLATE" });
}

function page(lang: string, title: string, body: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>
${body}
</body>
</html>`;
}

/** SMIL clock value, e.g. 0:01:02.345 */
function clock(seconds: number) {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = (s % 60).toFixed(3).padStart(6, "0");
  return `${h}:${String(m).padStart(2, "0")}:${rest}`;
}

function esc(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Characters XML forbids outright (stray control codes from PDFs).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

const STYLESHEET = `@namespace epub "http://www.idpf.org/2007/ops";
body { font-family: Literata, Georgia, serif; line-height: 1.6; margin: 0 5%; color: #2a1622; }
h1, h2 { font-family: "DM Serif Display", Georgia, serif; font-weight: normal; color: #542B46; line-height: 1.15; }
h1 { font-size: 1.8em; margin: 1.5em 0 1em; }
h2 { font-size: 1.45em; margin: 1.6em 0 0.8em; }
p { margin: 0 0 0.9em; text-align: left; }
blockquote { margin: 1em 1.5em; font-style: italic; }
nav ol { list-style: none; padding: 0; }
nav li { margin: 0.5em 0; }
nav a { color: #542B46; text-decoration: none; }
.cover { text-align: center; margin: 0; padding: 0; }
.cover img { max-width: 100%; max-height: 100vh; }
.${ACTIVE_CLASS} { background-color: rgba(214, 173, 114, 0.35); color: inherit; border-radius: 2px; }
`;
