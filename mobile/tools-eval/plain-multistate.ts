import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";
let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
// Fresh held-out queries, written before running, never used for tuning. [state, query, acceptable citation prefixes]
const Q: [string, string, string[]][] = [
 ["US-GA","guy hit his girlfriend in the face",["O.C.G.A. § 16-5-23","O.C.G.A. § 16-5-20","O.C.G.A. § 16-5-23.1"]],
 ["US-GA","drunk guy driving the wrong way",["O.C.G.A. § 40-6-391"]],
 ["US-GA","teenager stole a phone from target",["O.C.G.A. § 16-8-14","O.C.G.A. § 16-8-2"]],
 ["US-GA","he ran from me when I tried to detain him",["O.C.G.A. § 16-10-24"]],
 ["US-GA","refused to give his name and lied about his birthday",["O.C.G.A. § 16-10-25"]],
 ["US-GA","someone broke into my car overnight",["O.C.G.A. § 16-8-18"]],
 ["US-GA","man exposed himself at the park",["O.C.G.A. § 16-6-8"]],
 ["US-GA","pointed a pistol at his neighbor",["O.C.G.A. § 16-5-21","O.C.G.A. § 16-11-102"]],
 ["US-GA","ex boyfriend keeps following her",["O.C.G.A. § 16-5-90"]],
 ["US-GA","car with no tag",["O.C.G.A. § 40-2-8"]],
 ["US-FL","man broke into a home while the family was asleep",["Fla. Stat. § 810.02"]],
 ["US-FL","woman punched a cashier",["Fla. Stat. § 784.03"]],
 ["US-FL","driver took off when deputies tried to stop him",["Fla. Stat. § 316.1935"]],
 ["US-FL","had a crack pipe in his pocket",["Fla. Stat. § 893.147"]],
 ["US-FL","drunk and yelling outside a bar",["Fla. Stat. § 856.011","Fla. Stat. § 877.03"]],
 ["US-FL","sold pills to an undercover",["Fla. Stat. § 893.13"]],
 ["US-FL","grabbed a woman's purse and ran",["Fla. Stat. § 812.131","Fla. Stat. § 812.13"]],
 ["US-FL","set fire to his neighbor's shed",["Fla. Stat. § 806.01"]],
 ["US-OH","kicked his roommate and broke his nose",["Ohio Rev. Code § 2903.13","Ohio Rev. Code § 2903.11","Ohio Rev. Code § 2919.25"]],
 ["US-OH","driving with a suspended license",["Ohio Rev. Code § 4510.11","Ohio Rev. Code § 4510.14"]],
 ["US-OH","threatened to shoot up the school",["Ohio Rev. Code § 2909.23","Ohio Rev. Code § 2917.21","Ohio Rev. Code § 2903.21"]],
 ["US-OH","stole a car from a dealership lot",["Ohio Rev. Code § 2913.02","Ohio Rev. Code § 2913.03"]],
 ["US-OH","flushed the drugs when we knocked",["Ohio Rev. Code § 2921.12"]],
 ["US-NC","busted the windshield with a bat",["N.C. Gen. Stat. § 14-160","N.C. Gen. Stat. § 14-127"]],
 ["US-NC","guy offered the trooper $200 to forget the ticket",["N.C. Gen. Stat. § 14-218"]],
 ["US-NC","texting on his phone while driving",["N.C. Gen. Stat. § 20-137.4A"]],
 ["US-VA","shoplifted a pair of shoes",["Va. Code § 18.2-103","Va. Code § 18.2-96"]],
 ["US-VA","going 95 in a 65",["Va. Code § 46.2-862","Va. Code § 46.2-870"]],
 ["US-VA","refused to leave the bar after the manager told him",["Va. Code § 18.2-119"]],
 ["US-WA","slapped his wife during an argument",["Wash. Rev. Code § 9A.36.041","Wash. Rev. Code § 10.99"]],
 ["US-WA","stabbed a man outside a club",["Wash. Rev. Code § 9A.36.021","Wash. Rev. Code § 9A.36.011"]],
 ["US-AZ","drove off from the gas station without paying",["Ariz. Rev. Stat. § 13-1802","Ariz. Rev. Stat. § 13-1805"]],
 ["US-AZ","said he was a police officer to get into the house",["Ariz. Rev. Stat. § 13-2411","Ariz. Rev. Stat. § 13-2406"]],
 ["US-CO","held his girlfriend in the apartment against her will",["Colo. Rev. Stat. § 18-3-303"]],
 ["US-CO","hid her son from police who had a warrant",["Colo. Rev. Stat. § 18-8-105"]],
 ["US-PA","guy keyed my truck",["18 Pa.C.S. § 3304"]],
 ["US-PA","jumped out of the cruiser and ran in handcuffs",["18 Pa.C.S. § 5121","18 Pa.C.S. § 5104"]],
 ["US-MI","drunk driver crashed into a pole",["Mich. Comp. Laws § 257.625"]],
 ["US-MN","guy wouldn't pull over for the squad car",["Minn. Stat. § 609.487"]],
 ["US-WI","stole a package off the porch",["Wis. Stat. § 943.20"]],
 ["US-MO","sold meth out of his house",["Mo. Rev. Stat. § 579.055","Mo. Rev. Stat. § 579.020"]],
];
let h1=0,h3=0; const miss:string[]=[];
for (const [j,q,want] of Q) {
  const r = searchLaw(lib, q, [j,"US-FED"]).slice(0,5).map(f => f.entry?.current.citation ?? f.curated?.entry.code ?? "?");
  const i = r.findIndex(c => want.some(w => c.startsWith(w)));
  if (i===0) h1++; if (i>=0&&i<3) h3++; else miss.push(`${j} ${q} -> ${r.slice(0,3).join(" | ")}`);
}
console.log(`held-out top1 ${h1}/${Q.length} top3 ${h3}/${Q.length}`); console.log(miss.join("\n"));
