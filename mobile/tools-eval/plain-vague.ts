// Situation-style wording (an officer who doesn't know the offense name), Texas and California.
// Set A was tuned against on 2026-12-22; set B was written fresh the same day, scored 8/15 per state before tuning.
// Run: node --import tsx tools-eval/plain-vague.ts
import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";
const CASES: [string, string, string][] = [
  // [query, Texas first result, California first result]
  ["guy keeps calling his ex after she told him to stop", "42.07", "653m"],
  ["dude wont leave the store after manager told him to go", "30.05", "602"],
  ["kid took his moms car without asking", "31.07", "10851"],
  ["he lied about his name when i stopped him", "38.02", "148.9"],
  ["she slapped her boyfriend", "22.01", "273.5"],
  ["man pulled a knife during an argument", "22.02", "245"],
  ["someone keyed a car", "28.03", "594"],
  ["driver took off after hitting a parked car", "550.024", "20002"],
  ["teenager had a beer at the park", "106.05", "25662"],
  ["guy was passed out drunk on the sidewalk", "49.02", "647"],
  ["he had a pipe with residue in his pocket", "481.125", "11364"],
  ["woman used her dead mothers credit card", "32.31", "484g"],
  ["guy pushed the officer during the arrest", "38.03", "148"],
  ["he told the clerk he would shoot her", "22.07", "422"],
  ["lady won't stop texting her ex even though he blocked her", "42.07", "653m"],
  ["customer refused to leave the bar at closing", "30.05", "602"],
  ["teen borrowed the neighbor's truck without permission", "31.07", "10851"],
  ["gave me his brother's name and birthday", "38.02", "148.9"],
  ["husband shoved his wife into the wall", "22.01", "273.5"],
  ["guy waved a machete at his roommate", "22.02", "245"],
  ["somebody slashed my tires", "28.03", "594"],
  ["backed into a car in the lot and drove away", "550.024", "20002"],
  ["high schoolers drinking in a parking lot", "106.05", "25662"],
  ["man sleeping it off on a bus bench, can't stand up", "49.02", "647"],
  ["found a meth pipe in the cup holder", "481.125", "11364"],
  ["used his roommate's debit card at the gas station", "32.31", "484g"],
  ["caller says ex said he's going to come burn her house down", "22.07", "422"],
];
let all: LawVersion[] = []; for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
for (const [state, col] of [["US-TX", 1], ["US-CA", 2]] as const) {
  const juris = [state, "US-FED"]; const lib = applyUpdates(emptyLibrary(), all.filter((v) => juris.includes(v.jurisdiction))).library;
  let ok = 0;
  for (const c of CASES) { const top = searchLaw(lib, c[0], juris)[0]?.key ?? ""; if (top.endsWith(`§ ${c[col]}`)) ok++; else console.log(`MISS ${state}: ${c[0]} -> ${top}`); }
  console.log(`${state} vague top1 ${ok}/${CASES.length}`);
}
