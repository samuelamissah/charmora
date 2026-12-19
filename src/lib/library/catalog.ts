/**
 * Free classics that ship with Charmora, so there is something to press play
 * on from the first visit. All are in the public domain; the texts come from
 * Project Gutenberg with its headers removed, as its licence allows.
 * The full text of each lives in /public/library/<slug>.json and is fetched
 * only when opened.
 */
export interface LibraryBook {
  slug: string;
  title: string;
  author: string;
  year: string;
  words: number;
  blurb: string;
}

export const LIBRARY: LibraryBook[] = [
  {
    slug: "the-prophet",
    title: "The Prophet",
    author: "Kahlil Gibran",
    year: "1923",
    words: 12282,
    blurb: "Twenty-six short talks on love, work, children and death. One a night is a good habit.",
  },
  {
    slug: "happy-prince",
    title: "The Happy Prince and Other Tales",
    author: "Oscar Wilde",
    year: "1888",
    words: 16145,
    blurb: "Five fairy tales that are not really for children. The title story will stay with you.",
  },
  {
    slug: "alice",
    title: "Alice’s Adventures in Wonderland",
    author: "Lewis Carroll",
    year: "1865",
    words: 26299,
    blurb: "Down the rabbit-hole, with the Cheshire Cat, the Mad Hatter and a very cross Queen.",
  },
  {
    slug: "sherlock-holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    year: "1892",
    words: 104347,
    blurb: "Twelve cases, each about an hour long. Ideal for a commute.",
  },
  {
    slug: "meditations",
    title: "Meditations",
    author: "Marcus Aurelius",
    year: "c. 180",
    words: 56895,
    blurb: "A Roman emperor’s private notes on staying steady. Casaubon’s translation.",
  },
  {
    slug: "pride-and-prejudice",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    year: "1813",
    words: 121547,
    blurb: "Elizabeth Bennet, Mr Darcy and the best first line in English fiction.",
  },
];

export const LIBRARY_ID_PREFIX = "library-";

export function libraryBook(slug: string): LibraryBook | undefined {
  return LIBRARY.find((b) => b.slug === slug);
}

/** The library slug for a document id, if it's one of ours. */
export function librarySlug(documentId: string | undefined): string | null {
  return documentId?.startsWith(LIBRARY_ID_PREFIX) ? documentId.slice(LIBRARY_ID_PREFIX.length) : null;
}

/** Rough listening time at the default speed. */
export function listeningMinutes(words: number) {
  return Math.round(words / 160);
}

/** "45 min" or "2 h 44 min". */
export function formatListening(words: number) {
  const minutes = listeningMinutes(words);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
