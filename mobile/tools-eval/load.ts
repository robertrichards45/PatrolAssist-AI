import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion, searchLocal, LawLibrary } from "../src/core/lawSync";
const DIR = new URL("../assets/law/", import.meta.url).pathname;
let all: LawVersion[] = [];
for (const f of readdirSync(DIR)) all = all.concat(JSON.parse(readFileSync(DIR + f, "utf8")).versions);
export const lib: LawLibrary = applyUpdates(emptyLibrary(), all).library;
export const states = [...new Set(all.map((v) => v.jurisdiction))].sort();
export { searchLocal };
