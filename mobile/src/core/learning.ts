/**
 * On-device learning. Everything here is plain data the officer owns; nothing is
 * sent anywhere. The app gets better for each officer by:
 *  1. Spaced repetition: lesson cards come back right before they'd be forgotten.
 *  2. Competency mastery: training picks scenarios in the officer's weakest areas.
 *  3. Writing style: accepted edits to narratives teach preferred wording.
 *  4. Inspector feedback: checks an officer keeps dismissing get quieter; required
 *     items they add get enforced.
 *  5. Usage ranking: the tools and documents they use most float to the top.
 */

// ---------- 1. Spaced repetition (SM-2 variant) ----------
export type CardState = { ease: number; intervalDays: number; reps: number; due: string; lapses: number };
export const newCard = (today: Date = new Date()): CardState => ({ ease: 2.5, intervalDays: 0, reps: 0, due: iso(today), lapses: 0 });

/** grade: 0 = forgot, 1 = hard, 2 = good, 3 = easy */
export function review(card: CardState, grade: 0 | 1 | 2 | 3, today: Date = new Date()): CardState {
  let { ease, intervalDays, reps, lapses } = card;
  if (grade === 0) {
    reps = 0; lapses += 1; intervalDays = 1; ease = Math.max(1.3, ease - 0.2);
  } else {
    reps += 1;
    if (reps === 1) intervalDays = grade === 3 ? 3 : 1;
    else if (reps === 2) intervalDays = grade === 1 ? 3 : 6;
    else intervalDays = Math.round(intervalDays * (grade === 1 ? 1.2 : ease) * (grade === 3 ? 1.3 : 1));
    ease = Math.max(1.3, ease + (grade === 3 ? 0.15 : grade === 1 ? -0.15 : 0));
  }
  const due = new Date(today); due.setDate(due.getDate() + intervalDays);
  return { ease, intervalDays, reps, lapses, due: iso(due) };
}
export const isDue = (c: CardState, today: Date = new Date()) => c.due <= iso(today);

// ---------- 2. Competency mastery ----------
export type Mastery = Record<string, { score: number; attempts: number }>; // score 0..100

export function recordCompetency(m: Mastery, competency: string, result: number, weight = 0.35): Mastery {
  const r = Math.max(0, Math.min(100, result));
  const prev = m[competency];
  const score = prev ? Math.round(prev.score * (1 - weight) + r * weight) : Math.round(r);
  return { ...m, [competency]: { score, attempts: (prev?.attempts ?? 0) + 1 } };
}

/** Unpracticed competencies count as weakest so everything gets covered. */
export function weakest(m: Mastery, competencies: string[], n = 3): string[] {
  return [...competencies].sort((a, b) => (m[a]?.score ?? -1) - (m[b]?.score ?? -1)).slice(0, n);
}

// ---------- 3. Writing style ----------
export type StyleProfile = {
  person: "first" | "third" | null;
  timeFormat: "24h" | "12h" | null;
  phrases: Record<string, { replacement: string; count: number }>; // learned substitutions
};
export const emptyStyle = (): StyleProfile => ({ person: null, timeFormat: null, phrases: {} });

const words = (s: string) => s.split(/(\s+)/).filter((w) => w.length > 0);

/** Learn phrase-level substitutions between what the app drafted and what the officer kept. */
export function learnFromEdit(p: StyleProfile, draft: string, final: string): StyleProfile {
  const out: StyleProfile = { ...p, phrases: { ...p.phrases } };
  const a = draft.split(/(?<=[.!?])\s+/), b = final.split(/(?<=[.!?])\s+/);
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const [from, to] = diffPhrase(a[i], b[i]);
    if (!from || !to || from.length > 60 || to.length > 60 || from === to) continue;
    const key = from.toLowerCase();
    const cur = out.phrases[key];
    out.phrases[key] = cur && cur.replacement === to ? { replacement: to, count: cur.count + 1 } : { replacement: to, count: 1 };
  }
  if (/\bI (observed|saw|arrived|asked|contacted)\b/.test(final)) out.person = "first";
  else if (/\b(this officer|the reporting officer|R\/O|reporting deputy)\b/i.test(final)) out.person = "third";
  if (/\b([01]\d|2[0-3])[0-5]\d\s*(hours|hrs)\b/i.test(final)) out.timeFormat = "24h";
  else if (/\b\d{1,2}:\d{2}\s*(am|pm)\b/i.test(final)) out.timeFormat = "12h";
  return out;
}

/** Smallest differing middle span between two sentences (common prefix/suffix removed). */
export function diffPhrase(a: string, b: string): [string, string] {
  const wa = words(a), wb = words(b);
  let s = 0;
  while (s < wa.length && s < wb.length && wa[s] === wb[s]) s++;
  let ea = wa.length - 1, eb = wb.length - 1;
  while (ea >= s && eb >= s && wa[ea] === wb[eb]) { ea--; eb--; }
  return [wa.slice(s, ea + 1).join("").trim(), wb.slice(s, eb + 1).join("").trim()];
}

/** Apply substitutions the officer has made at least twice. */
export function applyStyle(text: string, p: StyleProfile, minCount = 2): string {
  let out = text;
  for (const [from, { replacement, count }] of Object.entries(p.phrases)) {
    if (count < minCount) continue;
    const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    out = out.replace(re, replacement);
  }
  return out;
}

// ---------- 4. Inspector feedback ----------
export type RuleFeedback = { dismissed: Record<string, number>; required: string[] };
export const emptyRuleFeedback = (): RuleFeedback => ({ dismissed: {}, required: [] });
export const dismissRule = (f: RuleFeedback, ruleId: string): RuleFeedback =>
  ({ ...f, dismissed: { ...f.dismissed, [ruleId]: (f.dismissed[ruleId] ?? 0) + 1 } });
/** A non-critical rule dismissed 3+ times is muted for this officer. */
export const isMuted = (f: RuleFeedback, ruleId: string, critical: boolean) => !critical && (f.dismissed[ruleId] ?? 0) >= 3;

// ---------- 5. Usage ranking ----------
export type Usage = Record<string, { count: number; last: number }>;
export const recordUse = (u: Usage, id: string, now = Date.now()): Usage => ({ ...u, [id]: { count: (u[id]?.count ?? 0) + 1, last: now } });
/** Frequency with recency decay (half-life 14 days); unused items keep their default order. */
export function rank<T extends string>(ids: T[], u: Usage, now = Date.now()): T[] {
  const score = (id: string) => {
    const x = u[id]; if (!x) return 0;
    return x.count * Math.pow(0.5, (now - x.last) / (14 * 86400000));
  };
  return ids.map((id, i) => ({ id, i, s: score(id) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.id);
}

function iso(d: Date) { return d.toISOString().slice(0, 10); }
