import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";
let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
const P = "Tex. Penal Code § ", T = "Tex. Transp. Code § ", H = "Tex. Health & Safety Code § ";
const Q: [string, string[]][] = [
 ["dude punched the bartender", [P+"22.01"]],
 ["kicked in the door and stole a tv from the house", [P+"30.02"]],
 ["she keyed his car", [P+"28.03"]],
 ["spray painted graffiti on a wall", [P+"28.08"]],
 ["found a baggie of meth in his pocket", [H+"481.115"]],
 ["swerving all over the road and smelled like beer", [P+"49.04"]],
 ["pulled his arm away when I tried to cuff him", [P+"38.03"]],
 ["took off running when I told him he was under arrest", [P+"38.04"]],
 ["wouldn't pull over when I hit my lights", [P+"38.04"]],
 ["gave me a fake name", [P+"38.02"]],
 ["smashed a car window and took a purse", [P+"30.04"]],
 ["cut the catalytic converter off a truck", [P+"31.03", P+"28.03"]],
 ["told her he was going to kill her", [P+"22.07"]],
 ["walked out of walmart with a tv without paying", [P+"31.03"]],
 ["passed out drunk on the sidewalk", [P+"49.02"]],
 ["robbed the store at gunpoint", [P+"29.03"]],
 ["snatched her purse and shoved her down", [P+"29.02"]],
 ["set his ex's car on fire", [P+"28.02"]],
 ["signed his dad's name on a check", [P+"32.21"]],
 ["refuses to leave the store after being told", [P+"30.05"]],
 ["called in a bomb threat to the school", [P+"22.07"]],
 ["small bag of weed in the car", [H+"481.121"]],
 ["open beer can in the cupholder", [P+"49.031"]],
 ["driving without a license", [T+"521.021", T+"521.025"]],
 ["driving on a suspended license", [T+"521.457"]],
 ["no insurance on the car", [T+"601.191"]],
 ["going 80 in a 55", [T+"545.351", T+"545.352"]],
 ["ran a red light", [T+"544.007"]],
 ["texting while driving", [T+"545.4251"]],
 ["street racing", [T+"545.420"]],
 ["held her in the bedroom and wouldn't let her leave", [P+"20.02"]],
 ["starving his dog", [P+"42.092"]],
 ["pretending to be a cop", [P+"37.11"]],
 ["offered me money to let him go", [P+"36.02"]],
 ["threw the drugs out the window during the chase", [P+"37.09"]],
 ["hid her boyfriend from the police", [P+"38.05"]],
 ["escaped from the back of the patrol car", [P+"38.06"]],
 ["slapped his wife", [P+"22.01"]],
 ["stabbed someone", [P+"22.02"]],
 ["broke into a storage unit", [P+"30.02"]],
 ["stole a bike", [P+"31.03"]],
 ["fake id at a bar", [T+"521.451", "Tex. Alco. Bev. Code § 106.07"]],
 ["got in a fight at a bar", [P+"42.01", P+"22.01"]],
 ["shot at a house from a car", [P+"22.05", P+"22.02"]],
 ["kept the rental car past the due date", [P+"31.04"]],
];
let hit1=0, hit3=0; const miss: string[] = [];
for (const [q, want] of Q) {
  const r = searchLaw(lib, q, ["US-TX","US-FED"]).slice(0,5).map(f => f.entry?.current.citation ?? f.curated?.entry.code ?? "?");
  const i = r.findIndex(c => want.includes(c));
  if (i===0) hit1++; if (i>=0 && i<3) hit3++; else miss.push(`${q}  ->  ${r.slice(0,3).join(" | ")}`);
}
console.log(`TX top1 ${hit1}/${Q.length}  top3 ${hit3}/${Q.length}`); console.log(miss.join("\n"));
