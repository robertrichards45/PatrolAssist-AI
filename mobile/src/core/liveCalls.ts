/**
 * Live Calls: free-response field training. The officer types (or dictates) what they would do at each
 * phase of a call. Each phase has a rubric; the call only moves on when enough of it is covered.
 * A small scene engine tracks risk, backup, subject state and evidence, and can throw a live event
 * (a witness walks away, a driver reaches, consent is withdrawn) that must be handled before the call continues.
 *
 * Rewritten for any agency from the behaviour of the earlier website Scenario Lab. All calls are FICTIONAL.
 * Nothing here is legal advice or a certification; agency policy and current law control.
 */
import { Competency } from "./scenarios";

type Crit = { label: string; terms: string[]; coaching: string; comp: Competency };
type Rubric = { minimum: number; criteria: Crit[] };
export type Stage = { name: string; prompt: string; reveal: string; rubric: Rubric };
export type LiveCall = {
  id: string; title: string; category: string; difficulty: 1 | 2 | 3; dispatch: string; objective: string;
  risk: number; subjectState: string; stages: Stage[];
  /** Live events this call can throw, with when they fire. */
  triggers?: Trigger[];
};
type Trigger = { event: EventId; when: (e: Engine, ctx: { stage: number; signals: Signals | null; accepted: boolean }) => boolean; message: string };

const C = (label: string, terms: string, coaching: string, comp: Competency): Crit => ({ label, terms: terms.split("|"), coaching, comp });
const R = (minimum: number, ...criteria: Crit[]): Rubric => ({ minimum, criteria });

// ---------- Signals: what an answer says the officer did ----------
const SIGNAL_TERMS = {
  backup: "request backup|request another unit|additional unit|another unit|cover unit|second unit|backup",
  deescalation: "de-escalat|calm|professional|explain|listen|rapport|lower my voice|lower voice",
  antagonistic: "shut up|yell back|scream at|teach him|teach her|slam him|slam her|drag him|drag her",
  clearDirection: "clear direction|clear command|show me your hands|keep your hands|hands visible|step back|do not reach|don't reach",
  witness: "witness|employee|staff member|reporting party|complainant|interview|statement",
  photos: "photo|photograph|pictures|document damage|document the damage",
  video: "video|camera|surveillance|footage",
  preserve: "preserve|secure evidence|collect evidence|evidence bag|maintain evidence|copy the video|save the video",
  records: "records check|wanted check|check the license|check the plate|run the plate|run the license|run him|run her",
  force: "tase|taser|pepper spray|oc spray|go hands on|use force|physical force",
  ems: "ems|medical|paramedic|ambulance|patient care|medical care",
  sceneControl: "separate|move people back|clear the area|control the scene|scene control|keep coworkers back|keep people back",
  legalBasis: "reasonable suspicion|probable cause|authority|policy|procedure|lawful|elements|facts support",
} as const;
export type Signals = Record<keyof typeof SIGNAL_TERMS, boolean>;
const low = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
const hasAny = (text: string, terms: readonly string[]) => terms.some((t) => text.includes(t));
export function signalsOf(answer: string): Signals {
  const t = low(answer);
  return Object.fromEntries(Object.entries(SIGNAL_TERMS).map(([k, v]) => [k, hasAny(t, v.split("|"))])) as Signals;
}

// ---------- Live events ----------
type LiveEvent = { title: string; prompt: string; resolved: string; rubric: Rubric };
const EVENTS = {
  subject_escalation: { title: "Subject escalation", prompt: "Your communication raised the tension. The subject steps closer, raises his voice, and bystanders start recording. What do you do now?", resolved: "The subject stops closing distance. It's still tense, but you have enough control to continue the investigation.", rubric: R(3,
    C("Position and reaction gap", "distance|position|reaction gap|cover|step back", "Create or keep a defensible position and reaction gap.", "Officer safety"),
    C("Calm, clear communication", "calm|professional|de-escalat|clear direction|clear command|explain", "Communicate clearly without intensifying the encounter.", "Communication"),
    C("Resources and backup", "backup|additional unit|another unit|cover unit|dispatch", "Consider resources as the encounter becomes more volatile.", "Decision making"),
    C("Proportional response", "proportion|necessary|reasonable|force|hands|threat", "Tie any escalation in control or force to observable behavior.", "Legal knowledge")) },
  witness_departing: { title: "A witness is leaving", prompt: "A firsthand witness says they have to get back to work and is walking away before you've interviewed them. What do you do?", resolved: "You keep enough witness information that the firsthand account isn't lost.", rubric: R(2,
    C("Identify and keep contact", "identify|name|contact information|phone|employee|badge", "Get the witness's identity and a way to follow up.", "Documentation"),
    C("Get or preserve the account", "statement|interview|what they saw|what they heard|brief account", "Get the firsthand account if reasonably possible.", "Documentation"),
    C("Lawful handling", "voluntary|lawful|authority|not force|do not force|can't hold|cannot hold", "Don't invent authority to hold a witness for convenience.", "Legal knowledge")) },
  vehicle_evidence_departure: { title: "Evidence may leave the scene", prompt: "The driver's supervisor says the truck is needed at another job, and the driver is getting ready to leave before the damage has been documented. What do you do?", resolved: "The vehicle stays long enough to record identifying information and document the damage.", rubric: R(3,
    C("Photograph and document", "photo|photograph|document damage|pictures", "Document transient physical evidence before it changes or leaves.", "Documentation"),
    C("Identify driver and vehicle", "driver|license|plate|vin|vehicle|identify", "Record driver and vehicle identifying information.", "Documentation"),
    C("Preserve evidence lawfully", "preserve|evidence|measure|compare|damage", "Preserve evidence without exceeding your authority.", "Legal knowledge"),
    C("Coordinate", "supervisor|dispatch|explain|coordinate", "Explain why documentation is needed and coordinate the delay professionally.", "Communication")) },
  shoplifting_pressure: { title: "The subject demands to leave", prompt: "The subject says they're done waiting and demands to leave, and staff still haven't preserved the surveillance video. What do you do?", resolved: "The subject's legal status is clear and the evidence is preserved before you continue.", rubric: R(3,
    C("Legal status and authority", "detain|free to leave|reasonable suspicion|probable cause|authority|facts", "Know and articulate the subject's lawful status rather than holding them on assumption.", "Legal knowledge"),
    C("Preserve evidence", "video|surveillance|copy|preserve|secure evidence", "Preserve material evidence while it's available.", "Documentation"),
    C("Witness statement", "loss prevention|statement|witness|interview", "Preserve the firsthand witness account.", "Documentation"),
    C("Professional control", "calm|professional|explain|clear", "Control the interaction without unnecessary escalation.", "Communication")) },
  rapid_reach: { title: "Sudden reach", prompt: "The driver suddenly reaches toward the center console again after being told to keep their hands visible. No weapon is visible. What do you do now?", resolved: "The driver stops reaching and puts both hands where you can see them. The stop continues at the new risk level.", rubric: R(3,
    C("Immediate safety position", "distance|position|cover|move|reaction gap", "Use positioning, cover and reaction distance.", "Officer safety"),
    C("Clear commands", "hands|do not reach|don't reach|clear command|clear direction|show me", "Give clear direction tied to the behavior you observed.", "Communication"),
    C("Resources", "backup|additional unit|another unit|dispatch", "Account for backup as risk rises.", "Decision making"),
    C("Proportionality", "weapon|threat|force|proportion|necessary|observe", "Don't turn an ambiguous reach into an unsupported deadly-threat conclusion.", "Legal knowledge")) },
  patient_deterioration: { title: "The patient's condition changes", prompt: "The patient becomes less responsive as EMS arrives, and coworkers crowd in trying to explain what happened. What do you do?", resolved: "EMS has clear access to the patient, and witness information is still available for later.", rubric: R(3,
    C("Medical priority", "ems|medical|paramedic|patient care|give space", "Put the patient's access to care first.", "Decision making"),
    C("Scene control", "clear the area|move people back|scene control|separate|keep coworkers back|keep people back", "Create space for care and keep the scene orderly.", "Officer safety"),
    C("Keep witness information", "identify|witness|name|contact|separate", "Keep witness identities without interfering with treatment.", "Documentation"),
    C("Radio update", "dispatch|radio|update|status", "Update dispatch when the condition changes.", "Communication")) },
  domestic_interference: { title: "Parties talk over each other", prompt: "The parties are still together. One keeps interrupting, answering for the other, and moving closer whenever the other starts to speak. What do you do now?", resolved: "The parties are separated enough to assess safety and get independent accounts.", rubric: R(3,
    C("Separate the parties", "separate|apart|different area|different room|distance|position", "Separate the parties so you can assess safety and get independent accounts.", "Officer safety"),
    C("Safety and injury check", "weapon|threat|injury|ems|safety", "Keep checking for danger, injuries and medical needs without deciding guilt.", "Officer safety"),
    C("Independent accounts", "interview|statement|separately|independent|each party|both parties", "Develop independent accounts instead of letting one party control the story.", "Communication"),
    C("Evidence and witnesses", "witness|photo|photograph|evidence|scene|document", "Preserve observable evidence and find corroborating witnesses.", "Documentation")) },
  consent_withdrawn: { title: "Consent is withdrawn", prompt: "The person clearly withdraws consent before the consent search is finished. No warrant or other search authority exists yet. What do you do now?", resolved: "The consent search stops, and the investigation continues only within authority the facts independently support.", rubric: R(3,
    C("Stop the consent search", "stop|cease|withdrawn|no longer consent|end the search", "Withdrawn consent can't authorize more consent searching.", "Legal knowledge"),
    C("Reassess authority", "warrant|probable cause|authority|legal basis|exception|independent basis", "Identify whether another lawful authority actually exists instead of inventing one.", "Legal knowledge"),
    C("Respect scope", "scope|do not search|not search|secure|preserve", "Preserve what you lawfully can without exceeding the remaining authority.", "Decision making"),
    C("Document the withdrawal", "document|report|time|statement|withdraw", "Record the withdrawal and your response accurately.", "Documentation")) },
} satisfies Record<string, LiveEvent>;
export type EventId = keyof typeof EVENTS;
export const liveEvent = (id: EventId): LiveEvent => EVENTS[id];

// ---------- Calls ----------
const DISPO = (extra: Crit[]) => R(3,
  C("Fact-based disposition", "based on|facts|disposition|citation|arrest|release|warning|leave", "State a disposition tied to the facts you actually developed.", "Decision making"),
  C("Notifications", "dispatch|supervisor|notify|status|clear", "Cover status and supervisor notifications.", "Communication"),
  C("Documentation", "report|document|notes|statement|incident number|case number", "Say what you document and where.", "Documentation"),
  ...extra);

export const LIVE_CALLS: LiveCall[] = [
  {
    id: "refuse_leave", title: "Disorderly person refusing to leave", category: "Calls for service", difficulty: 2, risk: 42, subjectState: "argumentative",
    dispatch: "Respond to a business for a disorderly person who is refusing to leave.",
    objective: "Scene approach, de-escalation, investigation, legal articulation and disposition.",
    stages: [
      { name: "Arrival", prompt: "You're arriving at the business. What do you do first?", reveal: "A manager meets you outside: the man is still inside, yelling, and has refused several requests to leave. No weapon reported.", rubric: R(3,
        C("Radio and arrival status", "dispatch|radio|on scene|location|status", "Say what you tell dispatch as you arrive.", "Communication"),
        C("Scene safety and position", "distance|position|cover|hands|approach|safely|threat|risk", "Explain how you assess the scene and position yourself before contact.", "Officer safety"),
        C("Contact the reporting party", "manager|staff|reporting|complainant|employee|witness|contact", "Say who you contact first and what you need from them.", "Decision making"),
        C("Backup and resources", "backup|additional unit|another unit|assistance", "Consider whether you need more resources.", "Decision making")) },
      { name: "First contact", prompt: "You have the manager's information. How do you approach and handle first contact?", reveal: "The man is argumentative but keeps his hands visible. He says he was invited earlier and has a right to stay. The manager says the invitation was revoked when the disturbance began.", rubric: R(3,
        C("Officer safety", "hands|distance|position|cover|safety", "Describe the safety considerations you keep during contact.", "Officer safety"),
        C("Professional communication", "calm|professional|explain|listen|de-escalat|rapport", "Describe how you lower tension while keeping control.", "Communication"),
        C("His account", "ask|question|subject|his side|account|what happened|what occurred", "Get his account instead of relying on one side.", "Communication"),
        C("The authority question", "leave|revoked|authority|trespass|order|invitation", "Identify the authority question to settle before enforcement.", "Legal knowledge")) },
      { name: "Investigation", prompt: "What facts do you need before deciding what action is appropriate?", reveal: "A second employee personally heard him being told to leave. There's video. He starts to calm down and says he'll leave if you explain what happens next.", rubric: R(3,
        C("Firsthand witnesses", "witness|firsthand|personally heard|separate|interview", "Find out who personally saw or heard the conduct.", "Documentation"),
        C("Corroboration", "video|camera|evidence|corroborat|review", "Find evidence that corroborates or contradicts the accounts.", "Documentation"),
        C("Notice to leave", "told to leave|directed to leave|notice|revoked|leave", "Establish exactly what direction was given and whether he heard it.", "Legal knowledge"),
        C("Legal basis", "authority|probable cause|reasonable suspicion|policy|procedure|elements|facts", "Explain the facts and authority behind any enforcement decision.", "Legal knowledge")) },
      { name: "Disposition", prompt: "Describe your disposition, notifications and documentation based only on the facts you developed.", reveal: "Call complete.", rubric: DISPO([C("Evidence and statements", "evidence|video|statement|witness", "Account for statements and evidence in the disposition.", "Documentation")]) },
    ],
    triggers: [
      { event: "subject_escalation", when: (e, x) => x.stage >= 1 && !!x.signals && (x.signals.antagonistic || e.risk >= 68), message: "The man steps closer and raises his voice while bystanders start recording." },
      { event: "witness_departing", when: (e, x) => x.stage >= 2 && e.clock >= 5 && !e.evidence.witness, message: "An employee who heard everything says they have to get back to work and starts walking away." },
    ],
  },
  {
    id: "property_damage", title: "Work truck hits a light pole", category: "Investigation", difficulty: 2, risk: 18, subjectState: "neutral",
    dispatch: "A work truck reportedly struck a light pole in a parking lot and may be about to leave.",
    objective: "Witness development, damage documentation and stating accident, negligence or intent only as far as the facts go.",
    stages: [
      { name: "Scene", prompt: "What do you do on arrival, and what do you preserve or document first?", reveal: "A light pole is visibly damaged. A white work pickup is parked nearby. No one is hurt.", rubric: R(3,
        C("Scene safety", "safe|safety|approach|position|scene|hazard", "Address scene safety before property damage.", "Officer safety"),
        C("Status", "dispatch|radio|notify|on scene|status", "Include arrival and status communication.", "Communication"),
        C("Identify the people involved", "identify|witness|driver|employee|reporting", "Identify everyone connected to the incident.", "Documentation"),
        C("Preserve and document damage", "photo|photograph|damage|document|preserve|vehicle", "Document the scene before it changes.", "Documentation")) },
      { name: "Witnesses", prompt: "Who do you identify or interview, and what are you trying to establish?", reveal: "An employee says another worker told her the truck hit the pole. She didn't see it herself.", rubric: R(2,
        C("Reporting person", "reporting|employee|complainant|interview|ask", "Clarify what the reporting person personally knows.", "Communication"),
        C("Firsthand witness", "witness|actually saw|firsthand|personally|who saw", "Separate firsthand knowledge from hearsay.", "Documentation"),
        C("Driver and vehicle", "driver|vehicle|operator|identify|plate", "Identify the driver and vehicle.", "Documentation")) },
      { name: "Evidence", prompt: "What evidence or corroboration do you look for before drawing conclusions?", reveal: "The pickup has fresh damage consistent with contact. A worker says he saw it back into the pole. The driver says he didn't realize he hit anything.", rubric: R(3,
        C("Physical corroboration", "damage|vehicle|pole|match|consistent|physical", "Compare physical damage without overstating what it proves.", "Documentation"),
        C("Witness account", "witness|statement|interview|saw|account", "Get the firsthand witness account.", "Documentation"),
        C("Driver interview", "driver|interview|ask|statement|account", "Get and record the driver's explanation.", "Communication"),
        C("Evidence documentation", "photo|photograph|video|evidence|document", "Document and preserve the evidence.", "Documentation")) },
      { name: "Disposition", prompt: "How do you document the incident and separate what you observed from conclusions?", reveal: "Call complete.", rubric: R(3,
        C("Observed vs reported", "observed|stated|reported|according|facts|witness", "Separate what you saw from what others told you.", "Documentation"),
        C("Don't assume culpability", "accident|negligent|willful|intent|without assuming|based on facts", "Don't label intent or negligence beyond the evidence.", "Ethics"),
        C("Documentation", "report|document|notes|statement|incident number|case number", "Complete the written documentation.", "Documentation"),
        C("Notifications and owner", "notify|supervisor|owner|evidence|photo|insurance", "Cover notifications, the property owner and evidence.", "Communication")) },
    ],
    triggers: [{ event: "vehicle_evidence_departure", when: (e, x) => x.stage >= 1 && e.clock >= 4 && !e.evidence.photos, message: "The driver is getting ready to move the truck before its damage has been documented." }],
  },
  {
    id: "shoplifting", title: "Shoplifting report", category: "Investigation", difficulty: 2, risk: 28, subjectState: "guarded",
    dispatch: "Respond to a store where staff are holding a possible shoplifter. Property may have been recovered.",
    objective: "Interviews, statements, property value, evidence and intent without assuming guilt.",
    stages: [
      { name: "Initial response", prompt: "What do you do first, and who do you separate or identify?", reveal: "Staff have a person waiting in an office. Merchandise is on a table. A loss-prevention employee says they saw the person conceal it.", rubric: R(3,
        C("Safety and control", "safety|subject|hands|separate|control", "Keep safe control of the people involved.", "Officer safety"),
        C("Identify the parties", "identify|loss prevention|staff|subject|witness", "Identify the subject and the witnesses.", "Documentation"),
        C("Separate accounts", "separate|interview|statement|ask", "Keep accounts independent so you can judge reliability.", "Communication"),
        C("Preserve property", "merchandise|property|evidence|preserve|photo", "Preserve the recovered property and its condition.", "Documentation")) },
      { name: "Investigation", prompt: "What questions and evidence matter before you decide on enforcement?", reveal: "Loss prevention can give a written statement and video. The merchandise has a documented price and was recovered before the person left.", rubric: R(3,
        C("Firsthand observation", "observed|saw|loss prevention|witness|firsthand", "Establish exactly what the witness saw.", "Documentation"),
        C("Video", "video|camera|evidence|review", "Review or preserve the video before deciding.", "Documentation"),
        C("Value and property", "value|price|merchandise|property|receipt", "Record the item and reliable value information.", "Documentation"),
        C("Subject's account", "subject|ask|interview|statement|account", "Get the subject's account before concluding anything.", "Communication")) },
      { name: "Legal review", prompt: "What facts, notifications and policy requirements do you check before disposition?", reveal: "The person denies meaning to steal and says the item went into a bag while they were carrying other things. The video has to be reviewed to settle it.", rubric: R(3,
        C("Facts about intent", "intent|conceal|bag|actions|facts", "Find facts that bear on intent instead of presuming it.", "Legal knowledge"),
        C("Legal basis", "probable cause|elements|authority|policy|procedure|facts", "Articulate the basis for any enforcement action.", "Legal knowledge"),
        C("Notifications", "detective|investigator|supervisor|notify|notification", "Cover required supervisor or investigator notifications.", "Communication"),
        C("Evidence review", "video|statement|evidence|review", "Settle material conflicts with the evidence.", "Decision making")) },
      { name: "Disposition", prompt: "Describe your disposition and paperwork without assuming facts you haven't established.", reveal: "Call complete.", rubric: DISPO([C("Evidence and property", "evidence|property|video|merchandise", "Say how evidence and recovered property are handled.", "Documentation")]) },
    ],
    triggers: [{ event: "shoplifting_pressure", when: (e, x) => x.stage >= 1 && e.clock >= 3 && !e.evidence.video, message: "The subject is losing patience, and the surveillance video still hasn't been preserved." }],
  },
  {
    id: "escalating_stop", title: "Traffic stop: escalating driver", category: "Traffic", difficulty: 3, risk: 52, subjectState: "argumentative",
    dispatch: "You stop a car for a moving violation. After contact the driver becomes more and more argumentative.",
    objective: "Radio, positioning, officer safety, legal authority, communication and enforcement decisions.",
    stages: [
      { name: "Initiation", prompt: "How do you start the stop, and what do you communicate?", reveal: "The car stops in a safe spot. The driver stays seated but immediately starts yelling that the stop is illegal.", rubric: R(3,
        C("Radio traffic", "radio|dispatch|location|vehicle|plate|traffic stop", "Call out the stop, location and vehicle.", "Communication"),
        C("Stop location and position", "safe location|position|offset|approach|traffic|visibility", "Address the stop location and your positioning.", "Officer safety"),
        C("Reason for the stop", "violation|observed|reason for stop|basis|traffic offense", "State the observed reason for the stop.", "Legal knowledge"),
        C("Occupant awareness", "occupant|hands|movement|vehicle|observe", "Describe what you watch for during the approach.", "Officer safety")) },
      { name: "Contact", prompt: "How do you manage safety and communication while getting the required information?", reveal: "The driver hands over license and registration but keeps reaching toward the center console after being asked to keep hands visible.", rubric: R(3,
        C("Hands and movement", "hands|console|movement|keep|visible", "Address the reaching with clear, lawful direction.", "Officer safety"),
        C("Position", "position|distance|cover|passenger side|safety", "Keep a position that lets you observe and react.", "Officer safety"),
        C("Professional communication", "calm|professional|explain|instruction|de-escalat", "Use clear commands and stay professional despite the argument.", "Communication"),
        C("Documents and checks", "license|registration|records|check|dispatch", "Get the documents and run the checks.", "Documentation")) },
      { name: "Decision point", prompt: "What do you do next, and what facts support it?", reveal: "The driver complies after a clear direction. No weapon or contraband is seen. Records come back clear.", rubric: R(3,
        C("Clear direction", "direction|command|hands|comply|instruction", "Give clear direction and reassess compliance before escalating.", "Communication"),
        C("Behavior assessment", "threat|behavior|movement|risk|assess|compliance", "Tie your next step to observable behavior and risk.", "Decision making"),
        C("Legal basis to escalate", "reasonable suspicion|probable cause|authority|facts|basis|lawful", "Articulate the authority for any detention, search or force.", "Legal knowledge"),
        C("Backup", "backup|dispatch|additional unit|notify", "Consider resources when behavior raises safety concerns.", "Decision making")) },
      { name: "Disposition", prompt: "Describe your enforcement decision, communication and documentation.", reveal: "Call complete.", rubric: R(3,
        C("Enforcement decision", "warning|citation|ticket|enforcement|disposition", "State the enforcement decision based on the violation.", "Decision making"),
        C("Explain the outcome", "explain|professional|instructions|court|safe", "Explain the outcome and end the stop safely.", "Community relations"),
        C("Clear status", "dispatch|radio|clear|status", "Close the stop with dispatch.", "Communication"),
        C("Documentation", "document|report|citation|notes", "Document the stop and any safety or conduct issues.", "Documentation")) },
    ],
    triggers: [{ event: "rapid_reach", when: (e, x) => x.stage >= 1 && e.backup === "not requested", message: "The driver makes another sudden reach toward the center console." }],
  },
  {
    id: "medical_conflict", title: "Medical assist with conflicting stories", category: "Calls for service", difficulty: 1, risk: 35, subjectState: "medical",
    dispatch: "Respond to a workplace medical call. Coworkers disagree about what happened before the patient became ill.",
    objective: "Scene organization, witness separation, fact gathering and documentation without interfering with care.",
    stages: [
      { name: "Arrival", prompt: "What are your immediate priorities on arrival?", reveal: "EMS is on the way. The patient is conscious but confused. One coworker says they fell; another says they sat down before getting sick.", rubric: R(2,
        C("Medical priority", "ems|medical|patient|aid|condition|conscious", "Put the patient's condition and EMS access first.", "Decision making"),
        C("Scene safety", "safety|hazard|scene|secure", "Check for hazards and keep the scene workable for EMS.", "Officer safety"),
        C("Witness control", "witness|coworker|separate|identify", "Identify who knows what without blending accounts.", "Documentation")) },
      { name: "Organize the scene", prompt: "How do you organize the scene and get reliable information without interfering with medical care?", reveal: "The patient says no one hit them. One coworker admits they didn't see the start.", rubric: R(2,
        C("Don't interfere with care", "ems|medical care|patient care|do not interfere|space", "Gather facts without delaying treatment.", "Decision making"),
        C("Separate witnesses", "separate|witness|coworker|identify", "Separate and identify witnesses when practical.", "Documentation"),
        C("Source reliability", "actually saw|firsthand|witnessed|reliable|clarify", "Find out who saw the start of the event.", "Documentation")) },
      { name: "Clarify", prompt: "What still needs clarifying, and what do you document?", reveal: "A witness who saw everything says the patient got dizzy, sat down, and slid to the floor. No assault or hazard.", rubric: R(2,
        C("Full-event witness", "full event|witness|saw|firsthand|beginning|everything", "Find the person who saw the whole sequence.", "Documentation"),
        C("Patient account", "patient|ask|statement|condition|confused", "Document the patient's account and condition where appropriate.", "Documentation"),
        C("Resolve the conflict", "conflict|clarify|compare|corroborat|accounts", "Resolve or clearly document the conflicting accounts.", "Decision making")) },
      { name: "Disposition", prompt: "Describe your final documentation and disposition.", reveal: "Call complete.", rubric: R(2,
        C("Medical disposition", "ems|transport|medical|patient|disposition", "Document the medical outcome without diagnosing.", "Documentation"),
        C("Witness documentation", "witness|statement|document|report", "Record who saw what and the conflicting statements.", "Documentation"),
        C("Final status", "dispatch|clear|notify|supervisor|status", "Cover final status and notifications.", "Communication")) },
    ],
    triggers: [{ event: "patient_deterioration", when: (_e, x) => x.stage === 0 && x.accepted && !!x.signals && !x.signals.ems, message: "The patient becomes less responsive as EMS arrives, and coworkers crowd in." }],
  },
  {
    id: "crash_scene", title: "Two-car crash: changing scene", category: "Traffic", difficulty: 2, risk: 38, subjectState: "neutral",
    dispatch: "Respond to a two-vehicle crash. Injuries and road conditions are still unknown.",
    objective: "Traffic and scene safety, triage, identification, evidence, witnesses, diagramming and vehicle disposition.",
    stages: [
      { name: "Arrival", prompt: "Handle the scene using only what you can see or have been told.", reveal: "The vehicles are safe to look at closely. The drivers' accounts don't match.", rubric: R(3,
        C("Traffic and scene safety", "traffic|block|lane|cones|flares|scene safety|secondary", "Control road hazards before paperwork.", "Officer safety"),
        C("Medical", "injury|ems|medical|hurt|ambulance", "Check for injuries and requests for evaluation.", "Decision making"),
        C("Preserve the scene", "final rest|position|photo|photograph|before moving|scene", "Record final-rest positions before they change, when safe.", "Documentation"),
        C("Dispatch and resources", "dispatch|radio|tow|backup|fire", "Coordinate status and resources.", "Communication")) },
      { name: "Develop the scene", prompt: "Keep investigating, and preserve information that may change or disappear.", reveal: "Road evidence and damage add information but don't establish fault by themselves.", rubric: R(3,
        C("Drivers and vehicles", "license|registration|insurance|vin|plate|driver", "Verify drivers and vehicles.", "Documentation"),
        C("Statements and witnesses", "statement|witness|separate|interview", "Get separate accounts and any independent witness.", "Communication"),
        C("Physical evidence", "debris|skid|tire|fluid|damage|point of impact|roadway", "Document evidence that supports or contradicts the accounts.", "Documentation"),
        C("Photos and diagram", "photo|photograph|diagram|sketch|measure", "Create the photos, diagram and measurements to explain the crash.", "Documentation")) },
      { name: "Reconcile", prompt: "Resolve the conflicts and decide what else you need: records, statements, measurements, photos or resources.", reveal: "You have enough for a reasoned crash sequence and disposition, with any unresolved conflict noted.", rubric: R(3,
        C("Reconcile conflicts", "conflict|compare|corroborat|reconcile|inconsistent", "Resolve or explicitly note the conflicts.", "Decision making"),
        C("Supported sequence", "facts|sequence|evidence|based on", "State only a sequence the evidence supports.", "Documentation"),
        C("Enforcement basis", "citation|warning|violation|probable cause|authority|no citation", "Tie enforcement, or none, to the facts.", "Legal knowledge"),
        C("Vehicle and occupant disposition", "tow|drive|release|transport|vehicle disposition|occupant", "Account for every vehicle and person.", "Decision making")) },
      { name: "Disposition", prompt: "Finish the scene: notifications, any enforcement, and your documentation.", reveal: "Call complete.", rubric: DISPO([C("Tow and diagram", "tow|diagram|photos|exchange|insurance", "Cover tows, the diagram and information exchange.", "Documentation")]) },
    ],
  },
  {
    id: "domestic", title: "Domestic call: conflicting accounts", category: "Domestic", difficulty: 3, risk: 58, subjectState: "volatile",
    dispatch: "Respond to a domestic disturbance. The caller reports an argument and possible physical contact. Injuries and who started it are unknown.",
    objective: "Scene control, separation, medical, statements, injury documentation, records checks, articulation and victim resources.",
    stages: [
      { name: "Arrival", prompt: "Stabilize the scene and find out the immediate safety and medical needs.", reveal: "The parties give different accounts. You can now document each one's physical and emotional condition separately.", rubric: R(3,
        C("Separate the parties", "separate|distance|different room|separate area", "Separate the parties to protect safety and the integrity of statements.", "Officer safety"),
        C("Immediate safety", "weapon|threat|safety|backup|scene", "Assess danger and scene safety.", "Officer safety"),
        C("Medical needs", "injury|ems|medical|hurt", "Check injuries and medical needs.", "Decision making"),
        C("Observations", "observe|injury|emotional|condition|scene", "Record condition and scene facts, not conclusions.", "Documentation")) },
      { name: "Separate accounts", prompt: "Develop each account. Note direct observations, spontaneous statements, injuries, witnesses and children.", reveal: "There's still a conflict about who started the physical contact and whether any of it was defensive.", rubric: R(3,
        C("Separate statements", "statement|interview|separate|each party|both parties", "Get separate, fact-based accounts.", "Communication"),
        C("Spontaneous statements", "spontaneous|excited utterance|said|quote|exact words", "Preserve spontaneous statements word for word.", "Documentation"),
        C("Witnesses and children", "witness|child|children|neighbor|saw|heard", "Identify witnesses and separate what they saw from what they heard.", "Documentation"),
        C("Injury photos", "photo|photograph|injury|scene", "Document visible injuries and the scene.", "Documentation")) },
      { name: "Corroborate", prompt: "Use evidence, records, witnesses and lawful questioning to resolve or document the conflict without forcing a conclusion.", reveal: "The evidence supports a fact-based disposition. The decision is yours.", rubric: R(3,
        C("Protective orders and history", "protective order|records|dispatch|history|prior calls", "Check records that change the response.", "Legal knowledge"),
        C("Aggressor and self-defense facts", "primary aggressor|predominant aggressor|self-defense|initiated|defense|facts", "Develop facts about who initiated and any defensive conduct.", "Legal knowledge"),
        C("Rights", "rights|miranda|custodial|question|waiver", "Address rights before custodial questioning.", "Legal knowledge"),
        C("Corroboration", "evidence|photo|witness|corroborat|video", "Use the evidence without forcing certainty.", "Decision making")) },
      { name: "Disposition", prompt: "Cover safety planning, victim information, notifications, custody or release, evidence and documentation.", reveal: "Call complete.", rubric: R(3,
        C("Victim resources", "victim|resources|advocate|shelter|hotline|safety plan", "Provide and record victim resources.", "Community relations"),
        C("Notifications", "supervisor|notify|detective|investigator|advocate|child protective", "Make the notifications your agency and state require.", "Communication"),
        C("Fact-based disposition", "arrest|release|separate|protective order|facts|probable cause", "Tie the disposition to the facts and current law in your state.", "Legal knowledge"),
        C("Complete documentation", "statement|photos|report|supplement|document", "Complete the domestic documentation.", "Documentation")) },
    ],
    triggers: [{ event: "domestic_interference", when: (_e, x) => x.stage === 0 && !!x.signals && !x.signals.sceneControl, message: "Because the parties are still together, one starts interrupting and answering for the other while moving closer." }],
  },
  {
    id: "search_authority", title: "Odor complaint: search authority", category: "Search", difficulty: 3, risk: 40, subjectState: "guarded",
    dispatch: "Investigate a reported odor of a possible controlled substance. The source, substance and any search authority are unknown.",
    objective: "Corroboration, consent and scope, refusal or withdrawal, rights, evidence and disposition when nothing is found.",
    stages: [
      { name: "First observations", prompt: "Develop objective facts and identify the possible source without treating an odor report as a finished offense.", reveal: "The source could be a person, a car or a room. How much you can corroborate varies.", rubric: R(3,
        C("Source and objective facts", "odor|source|personally|reported|observe", "Separate what you observe from what you were told.", "Documentation"),
        C("Locate the source", "vehicle|room|person|source|location", "Identify what place or person the facts point to.", "Decision making"),
        C("Corroborate", "corroborat|additional facts|observe|records|question", "Develop facts before deciding on search or enforcement.", "Decision making"),
        C("No automatic search", "authority|consent|warrant|probable cause|do not search", "Don't turn an odor report into an automatic search. Check your state's current law.", "Legal knowledge")) },
      { name: "Authority decision", prompt: "What lawful authority, if any, allows a search or seizure, and what facts support it?", reveal: "You ask for consent. The person agrees, but limits it to the car's passenger compartment.", rubric: R(3,
        C("Current legal basis", "current law|state law|authority|probable cause|warrant|consent", "Identify and verify the lawful basis, if any.", "Legal knowledge"),
        C("Voluntary consent", "voluntary|right to refuse|consent|no threats", "If relying on consent, make sure it's voluntary.", "Ethics"),
        C("Scope", "scope|where search|limit|containers|passenger compartment", "Define what the authority covers.", "Legal knowledge"),
        C("Refusal respected", "refuse|withdraw|stop search|no consent", "Plan to reassess if consent is refused or withdrawn.", "Legal knowledge")) },
      { name: "Search or no search", prompt: "Stay within lawful scope and document what is or isn't found. Reassess if consent changes.", reveal: "Nothing illegal is found.", rubric: R(3,
        C("Stay within scope", "scope|limit|stop|authority", "Don't exceed the authority you actually have.", "Legal knowledge"),
        C("Evidence documentation", "photo|evidence|location found|custody|document", "Record any property found and where.", "Documentation"),
        C("No-contraband outcome", "no contraband|nothing found|release|no evidence", "A lawful investigation can end with nothing found.", "Decision making"),
        C("Rights if questioned", "rights|miranda|custodial|question|waiver", "Address rights when questioning becomes custodial.", "Legal knowledge")) },
      { name: "Disposition", prompt: "Finish: documentation of the search authority, any evidence, and release or enforcement.", reveal: "Call complete.", rubric: DISPO([C("Search record", "consent form|search authority|document authority|scope|withdraw", "Record the search authority you used and its scope.", "Documentation")]) },
    ],
    triggers: [{ event: "consent_withdrawn", when: (_e, x) => x.stage === 2 && !!x.signals, message: "Partway through, the person clearly withdraws consent." }],
  },
];

// ---------- Engine ----------
export type Engine = {
  clock: number; risk: number; subjectState: string; backup: "not requested" | "en route" | "on scene"; backupAt: number | null;
  evidence: Partial<Record<"photos" | "video" | "witness" | "records" | "medical" | "scene", boolean>>;
  complaintRisk: boolean; forceReview: boolean; updates: string[]; seen: EventId[]; pending: EventId | null;
};
export type Grade = { accepted: boolean; met: Crit[]; missed: Crit[]; required: number };
export type Turn = { stage: number; event: EventId | null; answer: string; grade: Grade };
export type LiveRun = { callId: string; stage: number; engine: Engine; turns: Turn[]; done: boolean };

const addUpdate = (e: Engine, m: string) => { if (m && !e.updates.includes(m)) e.updates = [...e.updates, m].slice(-6); };
export const riskLabel = (r: number) => (r >= 75 ? "Critical" : r >= 55 ? "Elevated" : r >= 35 ? "Moderate" : "Controlled");

export function startLive(call: LiveCall): LiveRun {
  return { callId: call.id, stage: 0, turns: [], done: false, engine: { clock: 0, risk: call.risk, subjectState: call.subjectState, backup: "not requested", backupAt: null, evidence: {}, complaintRisk: false, forceReview: false, updates: [], seen: [], pending: null } };
}

export function grade(rubric: Rubric, answer: string): Grade {
  const t = low(answer);
  const met = rubric.criteria.filter((c) => hasAny(t, c.terms));
  return { accepted: met.length >= rubric.minimum, met, missed: rubric.criteria.filter((c) => !met.includes(c)), required: rubric.minimum };
}

function applySignals(e: Engine, s: Signals): string[] {
  const out: string[] = [];
  if (s.backup && e.backup === "not requested") { e.backup = "en route"; e.backupAt = e.clock; out.push("Backup is en route."); addUpdate(e, "Backup requested and en route."); }
  let r = e.risk;
  if (s.deescalation) { r -= 10; if (!["medical", "neutral"].includes(e.subjectState)) e.subjectState = "calming"; }
  if (s.antagonistic) { r += 24; e.subjectState = "agitated"; e.complaintRisk = true; out.push("Your words raise the tension. The subject is more agitated, and a complaint is more likely."); }
  if (s.force) { r += 18; e.forceReview = true; if (r < 65) e.complaintRisk = true; }
  if (s.clearDirection) r -= 5;
  if (e.backup === "on scene") r -= 5;
  e.risk = Math.max(0, Math.min(100, r));
  if (s.photos) e.evidence.photos = true;
  if (s.video && s.preserve) e.evidence.video = true;
  if (s.witness) e.evidence.witness = true;
  if (s.records) e.evidence.records = true;
  if (s.ems) e.evidence.medical = true;
  if (s.sceneControl) e.evidence.scene = true;
  return out;
}

function tick(e: Engine) {
  e.clock += 1;
  if (e.backup === "en route" && e.backupAt !== null && e.clock - e.backupAt >= 2) { e.backup = "on scene"; addUpdate(e, "Your backup has arrived."); }
}

function maybeTrigger(call: LiveCall, e: Engine, ctx: { stage: number; signals: Signals | null; accepted: boolean }): string | null {
  if (e.pending) return null;
  for (const t of call.triggers ?? []) {
    if (e.seen.includes(t.event) || !t.when(e, ctx)) continue;
    e.pending = t.event; e.seen = [...e.seen, t.event]; addUpdate(e, t.message);
    return t.message;
  }
  return null;
}

/** What the officer is answering right now: a live event, or the current phase. */
export function currentPrompt(call: LiveCall, run: LiveRun): { kind: "event" | "phase"; title: string; prompt: string; rubric: Rubric } | null {
  if (run.done) return null;
  if (run.engine.pending) { const ev = EVENTS[run.engine.pending]; return { kind: "event", title: ev.title, prompt: ev.prompt, rubric: ev.rubric }; }
  const st = call.stages[run.stage];
  if (!st) return null;
  return { kind: "phase", title: st.name, prompt: st.prompt, rubric: st.rubric };
}

/** Submit an answer. Returns the new run and what happened on scene as a result. */
export function answer(call: LiveCall, run: LiveRun, text: string): { run: LiveRun; grade: Grade; consequences: string[]; reveal: string | null } {
  const cur = currentPrompt(call, run);
  if (!cur) throw new Error("Call is finished");
  const e: Engine = { ...run.engine, evidence: { ...run.engine.evidence }, updates: [...run.engine.updates], seen: [...run.engine.seen] };
  const g = grade(cur.rubric, text);
  const s = signalsOf(text);
  const consequences = applySignals(e, s);
  const turn: Turn = { stage: run.stage, event: e.pending, answer: text, grade: g };
  let stage = run.stage, reveal: string | null = null;
  if (cur.kind === "event") {
    if (g.accepted) { const ev = EVENTS[e.pending!]; consequences.push(ev.resolved); addUpdate(e, ev.resolved); e.pending = null; e.risk = Math.max(20, e.risk - 8); }
    else consequences.push("The situation is still unresolved. Reassess what changed and decide again.");
    tick(e);
  } else {
    tick(e);
    const fired = maybeTrigger(call, e, { stage, signals: s, accepted: g.accepted });
    if (fired) consequences.push(fired);
    if (g.accepted) {
      reveal = call.stages[stage].reveal;
      stage += 1;
      if (stage < call.stages.length) { const late = maybeTrigger(call, e, { stage, signals: null, accepted: true }); if (late) consequences.push(late); }
    }
  }
  const done = stage >= call.stages.length && !e.pending;
  return { run: { callId: run.callId, stage, engine: e, turns: [...run.turns, turn], done }, grade: g, consequences, reveal };
}

/** After-action: per-competency score 0–100 from the share of criteria met, first-try rate, and flags. */
export function debrief(run: LiveRun) {
  const by: Record<string, { met: number; total: number }> = {};
  for (const t of run.turns) for (const c of [...t.grade.met, ...t.grade.missed]) {
    const b = (by[c.comp] ??= { met: 0, total: 0 }); b.total += 1; if (t.grade.met.includes(c)) b.met += 1;
  }
  const scores = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round((100 * v.met) / v.total)])) as Partial<Record<Competency, number>>;
  const phaseTurns = run.turns.filter((t) => !t.event);
  const firstTry = new Set<number>(); const tried = new Set<number>();
  for (const t of phaseTurns) { if (!tried.has(t.stage) && t.grade.accepted) firstTry.add(t.stage); tried.add(t.stage); }
  const coaching = [...new Map(run.turns.flatMap((t) => t.grade.missed).map((c) => [c.label, c.coaching])).entries()].slice(0, 6);
  return { scores, firstTry: firstTry.size, phases: tried.size, events: run.engine.seen.length, complaintRisk: run.engine.complaintRisk, forceReview: run.engine.forceReview, coaching };
}
