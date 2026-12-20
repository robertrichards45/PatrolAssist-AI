/**
 * Generic documentation guides by incident type. These are GENERIC RECOMMENDATIONS
 * for complete documentation, not any agency's required paperwork. A department pack
 * or the officer can add their own required items; the app learns which items each
 * officer actually uses and orders them first.
 */
export type ChecklistItem = { id: string; text: string };
export type IncidentGuide = { id: string; label: string; items: ChecklistItem[]; reportTips: string[] };

const common = (prefix: string): ChecklistItem[] => [
  { id: `${prefix}_time`, text: "Times: dispatched, arrived, key events, cleared" },
  { id: `${prefix}_loc`, text: "Exact location (address, intersection or landmark)" },
  { id: `${prefix}_persons`, text: "Everyone involved, with role and contact information" },
  { id: `${prefix}_disposition`, text: "Disposition and any follow-up assigned" },
];

const g = (id: string, label: string, items: string[], reportTips: string[]): IncidentGuide => ({
  id, label, items: [...items.map((t, i) => ({ id: `${id}_${i}`, text: t })), ...common(id)], reportTips,
});

export const INCIDENT_GUIDES: IncidentGuide[] = [
  g("traffic_crash", "Traffic crash", [
    "Vehicles: year, make, model, color, plate, VIN, damage areas",
    "Drivers: license, insurance, registration status",
    "Injuries and whether EMS responded or was declined",
    "Road, weather and lighting conditions; traffic controls present",
    "Diagram with direction of travel and points of impact",
    "Photos of vehicles, scene and roadway evidence",
    "Witness statements",
    "Your state's crash report form, if the crash meets its reporting threshold",
  ], ["Separate what you measured from what you estimated.", "Attribute each driver's account to that driver."]),
  g("traffic_stop", "Traffic stop", [
    "Reason for the stop: the specific violation or behavior observed, where and when",
    "Vehicle: year, make, model, color, plate and state",
    "Driver and occupants: names, dates of birth, license status",
    "Records checks run and their results",
    "Statements by the driver and occupants, attributed to each",
    "Searches: the authority relied on (consent, probable cause, inventory, warrant) and what was found",
    "Enforcement action: citation numbers, warning, or arrest",
  ], ["State the observed violation in specific terms (\"crossed the center line three times in about half a mile\").", "Keep each occupant's statements and property separate."]),
  g("dui", "Impaired driving (DUI/DWI)", [
    "Driving behavior observed before the stop, with times and distances",
    "Observations at contact: odor, speech, eyes, coordination, containers, admissions (exact words)",
    "Who possessed any containers or substances (driver or a passenger), and how you know",
    "Standardized field sobriety tests offered: which, conditions, clues observed, or refusal",
    "Implied consent advisement: time given and the words used, per your state's current form",
    "Chemical test: type, time, result, operator and instrument, or refusal",
    "Arrest time and basis, or reason for release",
    "Vehicle disposition (tow, released to a sober licensed driver)",
  ], ["Describe what you saw, heard and smelled; don't write conclusions like \"he was drunk\".", "Record admissions word for word, with the time."]),
  g("theft", "Theft", [
    "Property description: brand, model, serial number, value and how value was determined",
    "When the property was last seen and when it was discovered missing",
    "Point of entry or method, if known",
    "Video sources and who controls them",
    "Victim's wish to prosecute, if your agency records it",
  ], ["State how the victim knows the item is missing.", "Avoid naming a suspect without the facts that point to them."]),
  g("property_damage", "Property damage", [
    "Damage description and estimated repair cost (and who estimated it)",
    "Photos before any cleanup",
    "Owner information",
    "How the damage is believed to have occurred, attributed to its source",
  ], ["Distinguish accidental from intentional only by what was observed or reported."]),
  g("domestic", "Domestic incident", [
    "Relationship between the parties",
    "Each party's account, separately attributed",
    "Visible injuries photographed; medical treatment offered/declined",
    "Children or other persons present",
    "Prior incidents, as reported",
    "Victim resources and any protective order information provided",
    "Your agency's domestic violence supplemental form or checklist",
  ], ["Quote key statements exactly.", "Describe injuries objectively (size, color, location)."]),
  g("assault", "Assault", [
    "Each party's account, separately attributed",
    "Injuries: description, photos, medical treatment",
    "Weapons or objects involved",
    "Witnesses and video sources",
  ], ["Describe actions, not conclusions (\"struck with a closed fist\" rather than \"attacked\")."]),
  g("welfare_check", "Welfare check", [
    "Who requested the check and why",
    "How contact was made (or attempts made)",
    "Condition of the person as observed",
    "Resources offered or notifications made",
  ], ["Record the person's own words about their condition where possible."]),
  g("found_property", "Found property", [
    "Item description and serial numbers",
    "Who found it, where and when",
    "Chain of custody: who handled it and where it was stored",
    "Owner notification attempts",
  ], ["Note the condition of the item when received."]),
  g("lost_property", "Lost property", [
    "Item description, serial numbers and value",
    "Where and when last seen",
    "How the owner can be contacted",
  ], []),
  g("suspicious", "Suspicious person or vehicle", [
    "What specifically drew attention (observed behavior)",
    "Descriptions of persons and vehicles",
    "Outcome of any contact",
  ], ["Describe specific, observable behavior — the reason for any stop must rest on articulable facts."]),
  g("public_assist", "Public assist", ["Nature of the assistance", "Referrals or resources provided"], []),
  g("impound", "Vehicle impound / tow", [
    "Authority and reason for the tow, per your agency policy",
    "Inventory, if your policy requires one",
    "Tow company, time requested and time of arrival",
    "Owner notification",
  ], ["Follow your agency's written inventory policy exactly."]),
  g("civil_process", "Civil process", ["Document served and case number", "Who was served, where and when", "Method of service"], []),
  g("supplemental", "Supplemental report", ["Original case number and report author", "What new information this report adds", "How the new information was obtained"], ["Do not repeat the original report; reference it."]),
];

export const guideFor = (id: string) => INCIDENT_GUIDES.find((x) => x.id === id);
export const incidentLabel = (id: string) => guideFor(id)?.label ?? id.replace(/_/g, " ");

/** Icon for each incident type (Ionicons names), used in pickers and lists. */
export const INCIDENT_ICONS: Record<string, string> = {
  traffic_crash: "car-outline", traffic_stop: "speedometer-outline", dui: "wine-outline", theft: "bag-handle-outline", property_damage: "hammer-outline", domestic: "home-outline",
  assault: "hand-left-outline", welfare_check: "heart-outline", found_property: "archive-outline", lost_property: "search-outline",
  suspicious: "eye-outline", public_assist: "people-outline", impound: "car-sport-outline", civil_process: "document-attach-outline",
  supplemental: "document-text-outline",
};
