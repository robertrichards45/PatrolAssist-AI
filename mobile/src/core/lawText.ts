/**
 * Splits official statute text into paragraphs with an outline level, so the reader can indent
 * subsections the way the printed code does: (a) → 0, (1) → 1, (A) → 2, (i) → 3.
 * The text itself is never changed; only the layout is derived from it.
 */
export type LawPara = { marker: string; body: string; level: number };

const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x{1,3}|xi{1,3}|xiv|xv)$/;

function levelOf(tag: string, prev: number): number {
  if (/^\d+(-[a-z])?$/i.test(tag)) return 1;
  if (/^[A-Z]{1,2}(-[a-z])?$/.test(tag)) return 2;
  // "i", "v", "x" are both letters and roman numerals: they're roman only right after a capital-letter level.
  if (ROMAN.test(tag) && prev >= 2) return 3;
  if (/^[a-z]{1,2}(-\d+)?$/.test(tag)) return 0;
  return 0;
}

export function lawParagraphs(text: string): LawPara[] {
  const out: LawPara[] = [];
  let prev = -1;
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    // One line can open with several markers, e.g. "(a)(1) A person…" — the deepest one sets the indent.
    const m = line.match(/^((?:\([A-Za-z0-9.-]{1,6}\)\s*)+)(.*)$/s);
    if (!m) { out.push({ marker: "", body: line, level: prev < 0 ? 0 : Math.max(0, prev) }); continue; }
    const tags = [...m[1].matchAll(/\(([A-Za-z0-9.-]{1,6})\)/g)].map((x) => x[1]);
    let lvl = prev;
    for (const t of tags) lvl = levelOf(t, lvl);
    out.push({ marker: m[1].replace(/\s+/g, ""), body: m[2].trim(), level: lvl });
    prev = lvl;
  }
  return out;
}
