import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";
let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
// Fresh held-out queries, written before running, never used for tuning. [state, query, acceptable citation prefixes]
const Q: [string, string, string[]][] = [
 ["US-GA","woman bit her husband during a fight",["O.C.G.A. § 16-5-23","O.C.G.A. § 16-5-20","O.C.G.A. § 16-5-23.1"]],
 ["US-GA","kid took his dad's truck without permission",["O.C.G.A. § 16-8-2","O.C.G.A. § 16-8-11"]],
 ["US-GA","guy was smoking a joint in the park",["O.C.G.A. § 16-13-30","O.C.G.A. § 16-13-2"]],
 ["US-GA","burned down his own house for insurance",["O.C.G.A. § 16-7-60","O.C.G.A. § 16-7-62"]],
 ["US-GA","guy pushed me when I tried to arrest him",["O.C.G.A. § 16-10-24"]],
 ["US-GA","left a toddler alone in a hot car",["O.C.G.A. § 16-5-70"]],
 ["US-TX","broke into a church and stole the sound equipment",["Tex. Penal Code § 30.02"]],
 ["US-TX","wouldn't get out of the car when I ordered him to",["Tex. Penal Code § 38.03","Tex. Penal Code § 38.15"]],
 ["US-TX","he swallowed a baggie when I walked up",["Tex. Penal Code § 37.09"]],
 ["US-TX","threw a brick through a store window",["Tex. Penal Code § 28.03"]],
 ["US-FL","teen with a fake driver license at a club",["Fla. Stat. § 322.212","Fla. Stat. § 562.111"]],
 ["US-FL","choked his girlfriend until she passed out",["Fla. Stat. § 784.041","Fla. Stat. § 784.045","Fla. Stat. § 741.28","Fla. Stat. § 784.03"]],
 ["US-FL","took a car for a test drive and never came back",["Fla. Stat. § 812.014","Fla. Stat. § 817.52","Fla. Stat. § 812.155"]],
 ["US-OH","guy pissed on a cop car and ran",["Ohio Rev. Code § 2909.06","Ohio Rev. Code § 2909.07","Ohio Rev. Code § 2921.331","Ohio Rev. Code § 2907.09"]],
 ["US-OH","guy waved a knife at the clerk and took cash",["Ohio Rev. Code § 2911.01","Ohio Rev. Code § 2911.02"]],
 ["US-NC","hit a deer and left the car in the road",[]],
 ["US-NC","drove drunk with his kids in the back",["N.C. Gen. Stat. § 20-138.1","N.C. Gen. Stat. § 20-179"]],
 ["US-VA","pulled a gun on someone in a road rage",["Va. Code § 18.2-282","Va. Code § 18.2-51","Va. Code § 18.2-53.1"]],
 ["US-VA","sent threatening messages to his ex every night",["Va. Code § 18.2-60","Va. Code § 18.2-152.7:1","Va. Code § 18.2-427"]],
 ["US-WA","tried to pay the deputy to let him go",["Wash. Rev. Code § 9A.68.010"]],
 ["US-AZ","kept the rented trailer for months",["Ariz. Rev. Stat. § 13-1806","Ariz. Rev. Stat. § 13-1802"]],
 ["US-CO","guy squatting in a vacant house",["Colo. Rev. Stat. § 18-4-502","Colo. Rev. Stat. § 18-4-503","Colo. Rev. Stat. § 18-4-504"]],
 ["US-MI","woman hit her boyfriend with a frying pan",["Mich. Comp. Laws § 750.81","Mich. Comp. Laws § 750.82","Mich. Comp. Laws § 750.81a"]],
 ["US-MN","stole gas from a station",["Minn. Stat. § 609.52"]],
 ["US-PA","refused to tell the officer his real name",["18 Pa.C.S. § 4914","18 Pa.C.S. § 4906"]],
];
let h1=0,h3=0; const miss:string[]=[];
for (const [j,q,want] of Q) {
  const r = searchLaw(lib, q, [j,"US-FED"]).slice(0,5).map(f => f.entry?.current.citation ?? f.curated?.entry.code ?? "?");
  const i = r.findIndex(c => want.some(w => c.startsWith(w)));
  if (i===0) h1++; if (i>=0&&i<3) h3++; else miss.push(`${j} ${q} -> ${r.slice(0,3).join(" | ")}`);
}
console.log(`held-out top1 ${h1}/${Q.length} top3 ${h3}/${Q.length}`); console.log(miss.join("\n"));
