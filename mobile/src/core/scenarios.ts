/**
 * FTO / field training simulator. All scenarios are FICTIONAL and agency-neutral.
 * Each choice moves one or more competency scores; the engine picks the next
 * scenario in the officer's weakest competencies (learning.weakest).
 */
import { Mastery, recordCompetency } from "./learning";

export const COMPETENCIES = ["Communication", "Officer safety", "Documentation", "Legal knowledge", "Ethics", "Decision making", "Community relations"] as const;
export type Competency = (typeof COMPETENCIES)[number];

export type Choice = { text: string; next: string; effects: Partial<Record<Competency, number>>; feedback: string };
export type Node = { id: string; text: string; choices?: Choice[] };
export type Scenario = { id: string; title: string; summary: string; difficulty: 1 | 2 | 3; competencies: Competency[]; start: string; nodes: Record<string, Node> };

const S = (s: Omit<Scenario, "nodes"> & { nodes: Node[] }): Scenario => ({ ...s, nodes: Object.fromEntries(s.nodes.map((n) => [n.id, n])) });

export const SCENARIOS: Scenario[] = [
  S({
    id: "upset_driver", title: "Upset driver at a traffic stop", difficulty: 1,
    summary: "A driver stopped for a burned-out headlight is angry and recording you on their phone.",
    competencies: ["Communication", "Community relations", "Officer safety"], start: "a",
    nodes: [
      { id: "a", text: "You approach. The driver shouts, \"This is harassment, I'm recording you!\" and holds up a phone.", choices: [
        { text: "Introduce yourself, explain the reason for the stop calmly, and note that recording is fine.", next: "b", effects: { Communication: 20, "Community relations": 20 }, feedback: "Explaining the reason early lowers tension. In most places the public may record officers performing duties in public." },
        { text: "Order them to put the phone away before you talk.", next: "c", effects: { Communication: -15, "Community relations": -20 }, feedback: "Demanding they stop recording escalates the contact and may conflict with First Amendment protections recognized by many courts." },
      ] },
      { id: "b", text: "The driver lowers their voice: \"Fine. Which headlight?\" Their hands stay visible on the wheel.", choices: [
        { text: "Point it out, collect documents, keep watching hands and the interior while you talk.", next: "end_good", effects: { "Officer safety": 15, Communication: 10 }, feedback: "Good balance of courtesy and awareness." },
        { text: "Relax completely and lean on the window frame while chatting.", next: "end_mixed", effects: { "Officer safety": -15 }, feedback: "Courtesy doesn't require giving up position or awareness." },
      ] },
      { id: "c", text: "The driver gets louder and refuses. A crowd starts to gather.", choices: [
        { text: "Reset: apologize for the tone, explain the stop, and allow the recording.", next: "end_mixed", effects: { Communication: 15, "Decision making": 10 }, feedback: "Recovering is a skill. Acknowledging the misstep often works." },
        { text: "Threaten to arrest them for refusing to stop recording.", next: "end_bad", effects: { "Legal knowledge": -20, Ethics: -10 }, feedback: "Threatening arrest without a lawful basis creates liability and erodes trust." },
      ] },
      { id: "end_good", text: "The driver accepts a warning and thanks you. Your report notes the stop reason, the recording and the outcome." },
      { id: "end_mixed", text: "The stop ends without incident, but your FTO notes something to improve." },
      { id: "end_bad", text: "A supervisor is called to the scene. Your FTO schedules remedial training on public recording." },
    ],
  }),
  S({
    id: "welfare_quiet", title: "Welfare check: no answer", difficulty: 1,
    summary: "A neighbor asks you to check on an older resident who hasn't been seen for two days.",
    competencies: ["Decision making", "Documentation", "Community relations"], start: "a",
    nodes: [
      { id: "a", text: "No answer at the door. Mail is piled up. The neighbor says the resident usually walks a dog every morning.", choices: [
        { text: "Gather more facts: check windows for signs of distress, ask about relatives, try a phone number.", next: "b", effects: { "Decision making": 20, Documentation: 10 }, feedback: "Collecting articulable facts supports any decision about entry and makes your report stronger." },
        { text: "Leave a card and clear the call.", next: "end_bad", effects: { "Decision making": -20, "Community relations": -10 }, feedback: "With signs that something may be wrong, clearing without more effort can miss someone who needs help." },
      ] },
      { id: "b", text: "Through a window you see a person on the floor who isn't moving. You can hear a dog barking inside.", choices: [
        { text: "Request EMS and a supervisor, then make entry under your agency's emergency-aid policy.", next: "end_good", effects: { "Decision making": 20, "Legal knowledge": 15 }, feedback: "An objectively reasonable belief that someone inside needs immediate aid supports emergency entry (Brigham City v. Stuart, 2006). Follow your agency's policy." },
        { text: "Wait for a family member to bring a key.", next: "end_mixed", effects: { "Decision making": -15 }, feedback: "Delay can cost a life when there are clear signs of medical distress." },
      ] },
      { id: "end_good", text: "EMS treats the resident, who fell and couldn't get up. Your report documents each fact that led to entry." },
      { id: "end_mixed", text: "The resident survives, but your FTO discusses how the delay could have been avoided." },
      { id: "end_bad", text: "The neighbor calls again later. Your FTO reviews welfare-check expectations with you." },
    ],
  }),
  S({
    id: "found_wallet", title: "Found wallet with cash", difficulty: 1,
    summary: "A clerk hands you a wallet found in the store. It holds an ID and $340 in cash.",
    competencies: ["Ethics", "Documentation"], start: "a",
    nodes: [
      { id: "a", text: "You're alone with the wallet. Your shift is almost over.", choices: [
        { text: "Count the cash in front of the clerk or on camera, record the amount and items, and follow found-property procedures.", next: "end_good", effects: { Ethics: 20, Documentation: 20 }, feedback: "Counting in front of a witness protects you and the owner. Chain of custody starts now." },
        { text: "Toss it in your bag to deal with next shift.", next: "end_bad", effects: { Documentation: -25, Ethics: -10 }, feedback: "Unrecorded property, especially cash, invites complaints and breaks chain of custody." },
      ] },
      { id: "end_good", text: "The owner picks up the wallet the next day with every dollar accounted for." },
      { id: "end_bad", text: "The owner later says $40 is missing. Without documentation, you can't show otherwise." },
    ],
  }),
  S({
    id: "neighbor_dispute", title: "Neighbor dispute over noise", difficulty: 2,
    summary: "Two neighbors are arguing loudly in a driveway about a barking dog.",
    competencies: ["Communication", "Officer safety", "Community relations", "Decision making"], start: "a",
    nodes: [
      { id: "a", text: "Both are yelling and pointing. One is holding a garden rake.", choices: [
        { text: "Separate them with your partner, keep distance, and ask the person to set the rake down.", next: "b", effects: { "Officer safety": 20, Communication: 10 }, feedback: "Separation and distance lower the temperature and the risk." },
        { text: "Stand between them and tell both to calm down.", next: "c", effects: { "Officer safety": -15 }, feedback: "Standing between two agitated people with an object nearby puts you at risk." },
      ] },
      { id: "b", text: "Separated, each tells you their side. No one is injured, and there's no damage.", choices: [
        { text: "Listen to each, explain the options (mediation, animal control, civil remedies) and document both accounts.", next: "end_good", effects: { "Community relations": 20, Documentation: 15, "Decision making": 10 }, feedback: "Giving people options and documenting both sides often prevents the next call." },
        { text: "Tell them it's a civil matter and leave.", next: "end_mixed", effects: { "Community relations": -10 }, feedback: "It may be civil, but referrals and documentation help prevent repeat calls." },
      ] },
      { id: "c", text: "One shoves past you toward the other.", choices: [
        { text: "Create distance, call for backup and separate them.", next: "b", effects: { "Officer safety": 10, "Decision making": 10 }, feedback: "Good recovery." },
      ] },
      { id: "end_good", text: "Both agree to try mediation. No repeat calls this month." },
      { id: "end_mixed", text: "You're called back to the same address two days later." },
    ],
  }),
  S({
    id: "report_detail", title: "Report review: missing details", difficulty: 2,
    summary: "Your FTO hands back your theft report: \"Some property was stolen sometime yesterday.\"",
    competencies: ["Documentation", "Legal knowledge"], start: "a",
    nodes: [
      { id: "a", text: "What should you fix first?", choices: [
        { text: "Specify the property, its value and how value was determined, and the window of time it went missing.", next: "end_good", effects: { Documentation: 25 }, feedback: "Specific property and time details are what investigators and prosecutors need." },
        { text: "Add that the suspect was probably a neighbor, since the victim thinks so.", next: "end_bad", effects: { Documentation: -10, "Legal knowledge": -15 }, feedback: "Report the victim's belief as their statement, with the facts it's based on — never as your conclusion." },
      ] },
      { id: "end_good", text: "Your revised report gets approved." },
      { id: "end_bad", text: "Your FTO explains the difference between a reported belief and established facts." },
    ],
  }),
  S({
    id: "gift_offer", title: "A free meal offer", difficulty: 2,
    summary: "A restaurant owner says your meal is \"on the house\" because you keep the area safe.",
    competencies: ["Ethics", "Community relations"], start: "a",
    nodes: [
      { id: "a", text: "Your partner shrugs: \"Everybody does it.\"", choices: [
        { text: "Thank the owner and pay, following your agency's gratuity policy.", next: "end_good", effects: { Ethics: 20, "Community relations": 10 }, feedback: "Many agencies prohibit gratuities. Paying while staying friendly protects both you and the business." },
        { text: "Accept. It's just a sandwich.", next: "end_bad", effects: { Ethics: -20 }, feedback: "Small gratuities can create expectations and the appearance of favoritism. Check your agency policy." },
      ] },
      { id: "end_good", text: "The owner smiles and says they appreciate you either way." },
      { id: "end_bad", text: "Weeks later the owner asks for \"a little help\" with a parking ticket." },
    ],
  }),
  S({
    id: "silent_suspect", title: "Questioning after an arrest", difficulty: 3,
    summary: "A person you arrested for shoplifting is handcuffed in your patrol car and starts talking.",
    competencies: ["Legal knowledge", "Documentation", "Ethics"], start: "a",
    nodes: [
      { id: "a", text: "Without any question from you, they say, \"I only took it because my kid needed it.\" You want to ask follow-up questions.", choices: [
        { text: "Record the spontaneous statement word for word, and give the rights advisement your agency requires before asking questions.", next: "b", effects: { "Legal knowledge": 25, Documentation: 15 }, feedback: "Volunteered statements aren't interrogation. Custody plus questioning requires a rights advisement first (Miranda v. Arizona, 1966; for service members, Article 31(b), UCMJ)." },
        { text: "Start asking questions right away while they're talking.", next: "end_bad", effects: { "Legal knowledge": -25 }, feedback: "Custodial questioning without the required advisement can make the answers inadmissible." },
      ] },
      { id: "b", text: "After the advisement, they say they want a lawyer.", choices: [
        { text: "Stop questioning and document the request and the time.", next: "end_good", effects: { "Legal knowledge": 20, Ethics: 10 }, feedback: "Questioning must stop once a lawyer is requested (Edwards v. Arizona, 1981)." },
        { text: "Keep talking casually about the case to see if they'll open up.", next: "end_bad", effects: { "Legal knowledge": -20, Ethics: -15 }, feedback: "Words likely to draw out an incriminating response count as interrogation (Rhode Island v. Innis, 1980)." },
      ] },
      { id: "end_good", text: "Your report clearly separates the volunteered statement, the advisement and the request for counsel." },
      { id: "end_bad", text: "The prosecutor tells you the statements may be suppressed. Your FTO schedules a review." },
    ],
  }),
  S({
    id: "crash_injury", title: "Two-car crash with a possible injury", difficulty: 2,
    summary: "Two cars collided at an intersection. One driver is holding their neck.",
    competencies: ["Officer safety", "Decision making", "Documentation"], start: "a",
    nodes: [
      { id: "a", text: "Traffic is still moving around the scene.", choices: [
        { text: "Position your vehicle to protect the scene, turn on your lights, request EMS, then check on both drivers.", next: "b", effects: { "Officer safety": 20, "Decision making": 15 }, feedback: "Scene safety and medical needs come first." },
        { text: "Start collecting licenses right away.", next: "b", effects: { "Officer safety": -15, "Decision making": -10 }, feedback: "Paperwork can wait. An unprotected scene and an injured driver can't." },
      ] },
      { id: "b", text: "EMS evaluates the driver. Both drivers say the other ran the red light.", choices: [
        { text: "Record each account separately, look for witnesses and cameras, photograph the scene and draw a diagram.", next: "end_good", effects: { Documentation: 25 }, feedback: "Conflicting accounts are common. Independent evidence settles them." },
        { text: "Decide who was at fault from who seems more believable.", next: "end_bad", effects: { Documentation: -15, "Decision making": -15 }, feedback: "Fault should rest on evidence, not demeanor." },
      ] },
      { id: "end_good", text: "A store camera shows the light sequence. Your report and diagram match it." },
      { id: "end_bad", text: "An insurance company disputes your report. You had no independent evidence." },
    ],
  }),
];

export type RunState = { scenarioId: string; nodeId: string; log: { node: string; choice: string; feedback: string }[]; delta: Partial<Record<Competency, number>> };

export const startRun = (s: Scenario): RunState => ({ scenarioId: s.id, nodeId: s.start, log: [], delta: {} });

export function choose(s: Scenario, st: RunState, i: number): RunState {
  const node = s.nodes[st.nodeId]; const c = node.choices?.[i];
  if (!c) throw new Error("Invalid choice");
  const delta = { ...st.delta };
  for (const [k, v] of Object.entries(c.effects)) delta[k as Competency] = (delta[k as Competency] ?? 0) + (v ?? 0);
  return { ...st, nodeId: c.next, log: [...st.log, { node: node.text, choice: c.text, feedback: c.feedback }], delta };
}

export const isFinished = (s: Scenario, st: RunState) => !s.nodes[st.nodeId].choices?.length;

/** Convert a finished run into 0..100 results and fold them into mastery. */
export function scoreRun(s: Scenario, st: RunState, m: Mastery): { results: Partial<Record<Competency, number>>; mastery: Mastery } {
  let out = m; const results: Partial<Record<Competency, number>> = {};
  for (const c of s.competencies) {
    const r = Math.max(0, Math.min(100, 50 + (st.delta[c] ?? 0) * 1.25));
    results[c] = Math.round(r); out = recordCompetency(out, c, r);
  }
  return { results, mastery: out };
}

/** Pick the scenario that best targets the officer's weakest areas, avoiding recent repeats.
 *  Each scenario scores by how far below mastery its competencies are (unpracticed = 100 short). */
export function recommend(m: Mastery, recent: string[], level: 1 | 2 | 3): Scenario {
  const pool = SCENARIOS.filter((s) => s.difficulty <= level && !recent.slice(-3).includes(s.id));
  const list = pool.length ? pool : SCENARIOS;
  const deficit = (c: string) => 100 - (m[c]?.score ?? 0);
  const need = (s: Scenario) => Math.max(...s.competencies.map(deficit)) * 2 + s.competencies.reduce((a, c) => a + deficit(c), 0) / s.competencies.length;
  return [...list].sort((a, b) => need(b) - need(a) || b.difficulty - a.difficulty)[0];
}
