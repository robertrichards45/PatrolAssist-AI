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

/**
 * Offense levels named in the official text ("Class A misdemeanor", "felony of the third degree",
 * "gross misdemeanor", "civil infraction"…), in order of appearance. Read straight from the statute;
 * a section can name several (different levels for repeat offenses, amounts, injuries).
 */
const LEVEL = /\b(capital felony|state jail felony|(?:class|level) (?:[a-i]\d?|\d)(?: drug)? (?:felony|misdemeanor)|(?:felony|misdemeanor) of the (?:first|second|third|fourth|fifth) degree|(?:first|second|third|fourth|fifth)[- ]degree (?:felony|misdemeanor)|gross misdemeanor|high misdemeanor|minor misdemeanor|summary offense|petty offense|(?:civil|traffic|noncriminal traffic|noncriminal) infraction)\b/gi;

export function offenseLevels(text: string, max = 4): string[] {
  const seen = new Map<string, string>();
  for (const m of text.matchAll(LEVEL)) {
    let s = m[1].toLowerCase().replace(/\s+/g, " ");
    s = s.replace(/^(class|level) ([a-i]\d?|\d)/, (_, w: string, g: string) => `${w[0].toUpperCase()}${w.slice(1)} ${g.toUpperCase()}`);
    s = s[0].toUpperCase() + s.slice(1);
    if (!seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
    if (seen.size >= max) break;
  }
  if (!seen.size) { // Michigan, Minnesota and others: "is guilty of a felony punishable by imprisonment for not more than 5 years"
    for (const m of text.matchAll(/guilty of a (felony|misdemeanor)(?: punishable by imprisonment for not more than ([\w ]+?) (years?|days?|months?))?/gi)) {
      const lvl = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      const s = m[2] ? `${lvl}, up to ${m[2].toLowerCase()} ${m[3].toLowerCase()}` : lvl;
      if (!seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
      if (seen.size >= max) break;
    }
  }
  return [...seen.values()];
}

/** The sentence that defines the offense ("A person commits an offense if…"), shortened for a summary. */
export function keySentence(text: string, max = 280): string | null {
  const flat = text.replace(/\s+/g, " ");
  const m = flat.match(/[^.;:]*?(?:commits an offense if|commits the (?:crime|offense) of|commits [\w ]{1,40}? (?:if|by|when)|occurs when|whoever|is guilty of|it is unlawful|it shall be unlawful|(?:a|no) (?:person|driver|operator) (?:shall not|may not|shall)|any person who)[^]*?(?:(?<!\b\d{1,3})(?<!\bsubs?)(?<!\bss?)(?<!\bno)(?<!\bch)(?<!\bart)[.;](?=\s|$)|$)/i);
  if (!m) return null;
  let s = m[0].trim().replace(/^[-–—\s]+/, "").replace(/^\([^)]{1,6}\)\s*/, "").replace(/^\([^)]{1,6}\)\s*/, "").replace(/^[-–—\s]+/, "");
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, "") + "…";
  return s;
}

/**
 * A short passage of the official text around the officer's words, for the results list, with the
 * matched words marked so the screen can bold them. `words` are lowercase search words.
 */
export function snippet(text: string, words: string[], max = 170): { text: string; marks: [number, number][] } {
  const flat = text.replace(/\s+/g, " ").trim();
  const ws = words.filter((w) => w.length >= 3);
  const lower = flat.toLowerCase();
  let at = -1;
  for (const w of ws) { const i = lower.search(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)); if (i >= 0 && (at < 0 || i < at)) at = i; }
  let start = at < 0 ? 0 : Math.max(0, flat.lastIndexOf(" ", Math.max(0, at - 50)) + 1);
  let out = flat.slice(start, start + max);
  if (start + max < flat.length) out = out.replace(/\s+\S*$/, "") + "…";
  if (start > 0) out = "…" + out;
  const marks: [number, number][] = [];
  const ol = out.toLowerCase();
  for (const w of ws) for (const m of ol.matchAll(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\w*`, "g"))) marks.push([m.index!, m.index! + m[0].length]);
  marks.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const m of marks) { const l = merged[merged.length - 1]; if (l && m[0] <= l[1]) l[1] = Math.max(l[1], m[1]); else merged.push([...m]); }
  return { text: out, marks: merged };
}
