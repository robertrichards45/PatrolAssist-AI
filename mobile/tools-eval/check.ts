import { lib } from "./load";
// usage: node check.ts US-TX "Tex. Penal Code § 49.031" ...
const [, , st, ...cites] = process.argv;
for (const c of cites) {
  const e = Object.values(lib.entries).find((x) => x.current.jurisdiction === st && x.current.citation === c);
  console.log(e ? `OK   ${c} — ${e.current.title.slice(0, 70)} [${e.current.legal_status}]` : `MISS ${c}`);
}
