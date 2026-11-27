/**
 * Report Quality Inspector. Scores completeness, clarity, chronology, consistency,
 * presentation and integrity. It never scores legal sufficiency, probable cause,
 * or anyone's guilt or dangerousness (directive §17).
 */
import { isMuted, RuleFeedback } from "./learning";

export type Category = "Completeness" | "Clarity" | "Chronology" | "Consistency" | "Presentation" | "Integrity";
export type Finding = { ruleId: string; category: Category; message: string; fix: string; excerpt?: string; critical: boolean };
export type Inspection = { findings: Finding[]; scores: Record<Category, number>; overall: number; muted: number };

const COMMON_ABBR = new Set(["I", "A", "AM", "PM", "US", "USA", "ID", "OK", "TV", "DOB", "SSN", "DL", "VIN", "EMS", "CPR", "GPS", "DUI", "DWI", "UCMJ", "MP", "PD", "SO"]);
const MISSPELLINGS: Record<string, string> = {
  recieved: "received", occured: "occurred", seperate: "separate", definately: "definitely", untill: "until",
  arguement: "argument", accross: "across", begining: "beginning", beleive: "believe", wierd: "weird",
  neccessary: "necessary", posession: "possession", truely: "truly", vehical: "vehicle", vehicel: "vehicle",
  liscense: "license", lisence: "license", wittness: "witness", tresspass: "trespass", harrass: "harass",
  harrassment: "harassment", aquire: "acquire", fourty: "forty", alot: "a lot", stoped: "stopped",
};
const VAGUE = ["several", "some time", "a while", "a few", "numerous", "various", "a bunch", "kind of", "sort of", "stuff", "things"];
const CONCLUSORY = ["obviously", "clearly guilty", "was lying", "was guilty", "deserved", "for no reason", "typical", "acted suspicious", "suspicious behavior"];
const DISPOSITION = /\b(disposition|arrested|cited|released|transported|referred|cleared|closed|warned|unfounded|forwarded|pending|booked|issued|no further action|report only)\b/i;
const DATE = /\b(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|\d{4}-\d{2}-\d{2}|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2})\b/i;
const TIME = /\b(([01]?\d|2[0-3]):[0-5]\d\s*(am|pm)?|([01]\d|2[0-3])[0-5]\d\s*(hours|hrs))\b/gi;
const LOCATION = /\b(\d+\s+[A-Z][a-z]+\s+(st|street|ave|avenue|rd|road|blvd|dr|drive|ln|lane|way|hwy|highway|ct|court|pkwy)\b|intersection|mile marker|block of|building \d+|room \d+|parking lot|responded to [A-Z0-9])/i;

export function extractTimes(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(TIME)) {
    const raw = m[0].toLowerCase();
    let mins: number;
    const colon = raw.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/);
    if (colon) {
      let h = Number(colon[1]); const mm = Number(colon[2]);
      if (colon[3] === "pm" && h < 12) h += 12; if (colon[3] === "am" && h === 12) h = 0;
      mins = h * 60 + mm;
    } else {
      const d = raw.match(/(\d{2})(\d{2})/)!; mins = Number(d[1]) * 60 + Number(d[2]);
    }
    out.push(mins);
  }
  return out;
}

export function inspect(text: string, feedback?: RuleFeedback, departmentRequired: string[] = []): Inspection {
  const f: Finding[] = [];
  const add = (x: Finding) => f.push(x);
  const t = text.trim();
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean);

  if (t.length < 40) add({ ruleId: "too_short", category: "Completeness", message: "The narrative is very short.", fix: "Describe what happened, who was involved, what you did and the outcome.", critical: true });
  if (!DATE.test(t)) add({ ruleId: "no_date", category: "Completeness", message: "No date found.", fix: "State the date of the incident.", critical: true });
  if (extractTimes(t).length === 0) add({ ruleId: "no_time", category: "Completeness", message: "No times found.", fix: "Add the time of the call, arrival and key events.", critical: true });
  if (!LOCATION.test(t)) add({ ruleId: "no_location", category: "Completeness", message: "No specific location found.", fix: "Give an address, intersection, building or landmark.", critical: true });
  if (!DISPOSITION.test(t)) add({ ruleId: "no_disposition", category: "Completeness", message: "No disposition found.", fix: "State how the incident ended (for example: report only, cited, arrested, referred).", critical: true });

  const times = extractTimes(t);
  for (let i = 1; i < times.length; i++) {
    if (times[i] < times[i - 1] && times[i - 1] - times[i] < 12 * 60) {
      add({ ruleId: "time_order", category: "Chronology", message: "Times are not in order.", fix: "Put events in the order they happened, or explain why a later event is described first.", critical: false });
      break;
    }
  }

  const defined = new Set([...t.matchAll(/\(([A-Z]{2,6})\)/g)].map((m) => m[1]));
  const abbrs = [...new Set([...t.matchAll(/\b[A-Z]{2,6}\b/g)].map((m) => m[0]))].filter((a) => !COMMON_ABBR.has(a) && !defined.has(a) && !/^\d/.test(a));
  if (abbrs.length) add({ ruleId: "undefined_abbr", category: "Clarity", message: `Abbreviations not defined: ${abbrs.slice(0, 6).join(", ")}.`, fix: "Spell each out the first time, e.g. \"Field Training Officer (FTO)\".", critical: false });

  for (const v of VAGUE) {
    const m = t.match(new RegExp(`\\b${v}\\b`, "i"));
    if (m) { add({ ruleId: `vague_${v}`, category: "Clarity", message: `Vague wording: "${m[0]}".`, fix: "Use specific numbers, times or descriptions, or state that the detail is unknown.", excerpt: m[0], critical: false }); }
  }
  for (const c of CONCLUSORY) {
    const m = t.match(new RegExp(`\\b${c}\\b`, "i"));
    if (m) add({ ruleId: `conclusory_${c}`, category: "Integrity", message: `Conclusion or opinion without supporting facts: "${m[0]}".`, fix: "Describe the specific behavior you observed instead of the conclusion.", excerpt: m[0], critical: false });
  }
  const passive = t.match(/\bit was (reported|stated|said|learned|determined)\b(?! by)/i);
  if (passive) add({ ruleId: "unclear_attribution", category: "Integrity", message: `Unclear source: "${passive[0]}".`, fix: "Name who reported, stated or determined it.", excerpt: passive[0], critical: false });

  const first = /\bI\b/.test(t), third = /\b(this officer|the reporting officer|reporting deputy|R\/O)\b/i.test(t);
  if (first && third) add({ ruleId: "mixed_person", category: "Consistency", message: "Mixes first person (\"I\") and third person (\"this officer\").", fix: "Use one style throughout, following your agency's preference.", critical: false });

  const bad = [...new Set([...t.toLowerCase().matchAll(/\b[a-z]+\b/g)].map((m) => m[0]).filter((w) => w in MISSPELLINGS))];
  if (bad.length) add({ ruleId: "spelling", category: "Presentation", message: `Possible misspellings: ${bad.map((b) => `${b} → ${MISSPELLINGS[b]}`).join(", ")}.`, fix: "Correct the spelling.", critical: false });
  const long = sentences.filter((s) => s.split(/\s+/).length > 40);
  if (long.length) add({ ruleId: "long_sentence", category: "Presentation", message: `${long.length} sentence(s) over 40 words.`, fix: "Split long sentences so each covers one action or observation.", excerpt: long[0].slice(0, 80) + "…", critical: false });
  if (/[a-z]\s*\n?\s*[a-z]/.test(t) && sentences.some((s) => /^[a-z]/.test(s))) add({ ruleId: "capitalization", category: "Presentation", message: "Some sentences start with a lowercase letter.", fix: "Capitalize the first word of each sentence.", critical: false });

  for (const req of feedback?.required ?? []) {
    if (!t.toLowerCase().includes(req.toLowerCase())) add({ ruleId: `required_${req}`, category: "Completeness", message: `Your required item is missing: "${req}".`, fix: `Add "${req}" (you set this as required).`, critical: true });
  }
  for (const req of departmentRequired) {
    if (!t.toLowerCase().includes(req.toLowerCase())) add({ ruleId: `dept_required_${req}`, category: "Completeness", message: `Department-required item is missing: "${req}".`, fix: `Your department requires "${req}" in every report.`, critical: true });
  }

  const visible = feedback ? f.filter((x) => !isMuted(feedback, x.ruleId, x.critical)) : f;
  const cats: Category[] = ["Completeness", "Clarity", "Chronology", "Consistency", "Presentation", "Integrity"];
  const scores = Object.fromEntries(cats.map((c) => {
    const pen = visible.filter((x) => x.category === c).reduce((s, x) => s + (x.critical ? 25 : 10), 0);
    return [c, Math.max(0, 100 - pen)];
  })) as Record<Category, number>;
  const overall = Math.round(cats.reduce((s, c) => s + scores[c], 0) / cats.length);
  return { findings: visible, scores, overall, muted: f.length - visible.length };
}
