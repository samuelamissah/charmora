/**
 * Splits a sentence into narration and quoted speech, so dialogue can be read
 * in a second voice.
 *
 * Only double quotes count (“…” and "…"). Single quotes are left alone because
 * they can't be told apart from apostrophes reliably. Very short quotations
 * that don't end in punctuation are treated as scare quotes and stay with the
 * narrator ("the so-called “expert” said").
 */
export interface DialogueRun {
  text: string;
  quoted: boolean;
}

/** Walks the text and reports whether it ends inside an open quotation. */
export function endsInsideQuote(text: string, startsQuoted = false): boolean {
  let quoted = startsQuoted;
  for (const ch of text) {
    if (ch === "“") quoted = true;
    else if (ch === "”") quoted = false;
    else if (ch === '"') quoted = !quoted;
  }
  return quoted;
}

export function splitDialogue(text: string, startsQuoted = false): DialogueRun[] {
  const raw: DialogueRun[] = [];
  let quoted = startsQuoted;
  let buffer = "";
  const flush = () => {
    if (buffer.trim()) raw.push({ text: buffer.trim(), quoted });
    buffer = "";
  };

  for (const ch of text) {
    const opens = ch === "“" || (ch === '"' && !quoted);
    const closes = ch === "”" || (ch === '"' && quoted);
    if (opens && !quoted) {
      flush();
      quoted = true;
      buffer = ch;
    } else if (closes && quoted) {
      buffer += ch;
      flush();
      quoted = false;
    } else {
      buffer += ch;
    }
  }
  flush();

  // Scare quotes stay with the narrator; then merge neighbours with the same voice.
  const runs: DialogueRun[] = [];
  for (const run of raw) {
    const words = run.text.replace(/[“”"]/g, "").trim().split(/\s+/).filter(Boolean).length;
    const isScare = run.quoted && words < 3 && !/[.,!?;:…—]["”]?$/.test(run.text);
    const next = { text: run.text, quoted: run.quoted && !isScare };
    const last = runs[runs.length - 1];
    if (last && last.quoted === next.quoted) last.text = `${last.text} ${next.text}`;
    else runs.push(next);
  }
  // Pieces that are only punctuation can't be spoken on their own.
  return runs.filter((r) => /[\p{L}\p{N}]/u.test(r.text));
}

export function hasDialogue(text: string): boolean {
  return /[“”"]/.test(text);
}
