import { CONCEPTS } from "./concepts";
import { lib, states } from "./load";
const OFF = /commits? (an|the) offense|guilty of|is a (class [a-z0-9]+ )?(misdemeanor|felony)|shall be (fined|punished|imprisoned)|misdemeanor|felony|violation|unlawful for|prohibited/i;
const want = process.argv[2] ? process.argv.slice(2) : states.filter((s) => s !== "US-FED");
const entries = Object.values(lib.entries).filter((e) => e.current.legal_status !== "introduced" && e.current.legal_status !== "repealed");
for (const st of want) {
  const mine = entries.filter((e) => e.current.jurisdiction === st);
  const out: Record<string, string[]> = {};
  for (const [name, , re] of CONCEPTS) {
    out[name] = mine.filter((e) => re.test(e.current.title))
      .map((e) => ({ e, s: (OFF.test(e.current.official_text.slice(0, 2500)) ? 2 : 0) + (/defin|applicab|short title|plates|fee|report|records|study|grant|fund|council|board|commission/i.test(e.current.title) ? -3 : 0) - e.current.title.length / 200 }))
      .sort((a, b) => b.s - a.s).slice(0, 7).map(({ e }) => `${e.current.citation} — ${e.current.title.slice(0, 70)}`);
  }
  console.log(JSON.stringify({ [st]: out }));
}
