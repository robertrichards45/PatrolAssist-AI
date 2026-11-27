/**
 * Agency packs make the whole app versatile: wording, report sections, incident
 * types and suggested jurisdictions adapt to the officer's kind of agency.
 * A department can import its own pack (JSON) to override any field.
 */

export type Terms = {
  officer: string;        // "Officer", "Deputy", "Trooper", "Agent", "Military Police officer"
  officers: string;
  agency: string;         // "department", "sheriff's office", "provost marshal's office"
  supervisor: string;     // "Sergeant", "Watch Commander", "Shift Supervisor"
  report: string;         // "Incident Report", "Offense Report", "Military Police Report"
  subject: string;        // neutral term for the person involved
  caseNumber: string;     // "Case number", "Incident number", "Blotter number"
};

export type AgencyPack = {
  id: string;
  label: string;
  terms: Terms;
  reportSections: string[];
  incidentTypes: string[];            // ids from incidents.ts; order = priority
  suggestedJurisdictions: string[];   // registry codes; "PRIMARY" = the officer's state
  rightsAdvisement: string;           // which advisement family applies; reference only
  notes: string;
  requiredItems?: string[];           // department-required report items (enforced by the inspector)
  source: "built-in" | "imported";
};

const BASE_SECTIONS = ["Summary", "Details / Narrative", "Persons involved", "Evidence and property", "Actions taken", "Disposition"];
const CIVIL_INCIDENTS = ["traffic_crash", "theft", "property_damage", "domestic", "assault", "welfare_check", "found_property", "lost_property", "suspicious", "public_assist", "impound", "supplemental"];

const civilian = (id: string, label: string, t: Partial<Terms>, extra: Partial<AgencyPack> = {}): AgencyPack => ({
  id, label,
  terms: { officer: "Officer", officers: "officers", agency: "department", supervisor: "Sergeant", report: "Incident Report", subject: "subject", caseNumber: "Case number", ...t },
  reportSections: BASE_SECTIONS,
  incidentTypes: CIVIL_INCIDENTS,
  suggestedJurisdictions: ["PRIMARY", "US-FED"],
  rightsAdvisement: "Miranda (custodial interrogation)",
  notes: "",
  source: "built-in",
  ...extra,
});

export const BUILT_IN_PACKS: AgencyPack[] = [
  civilian("municipal", "Municipal police", {}),
  civilian("sheriff", "Sheriff's department", { officer: "Deputy", officers: "deputies", agency: "sheriff's office", report: "Offense Report" }, {
    incidentTypes: [...CIVIL_INCIDENTS, "civil_process"],
  }),
  civilian("state_police", "State police", { officer: "Trooper", officers: "troopers", agency: "state police" }, {
    incidentTypes: ["traffic_crash", "suspicious", "impound", "public_assist", ...CIVIL_INCIDENTS.filter((x) => !["traffic_crash", "suspicious", "impound", "public_assist"].includes(x))],
  }),
  civilian("highway_patrol", "Highway patrol", { officer: "Trooper", officers: "troopers", agency: "highway patrol" }, {
    incidentTypes: ["traffic_crash", "impound", "public_assist", "suspicious", "property_damage", "supplemental"],
  }),
  civilian("federal", "Federal law enforcement", { officer: "Agent", officers: "agents", agency: "agency", supervisor: "Supervisory Agent", report: "Report of Investigation" }, {
    suggestedJurisdictions: ["US-FED", "PRIMARY"],
  }),
  {
    id: "military_police",
    label: "Military police",
    terms: { officer: "Military Police officer", officers: "military police", agency: "provost marshal's office", supervisor: "Patrol Supervisor", report: "Military Police Report", subject: "subject", caseNumber: "Blotter / case number" },
    reportSections: BASE_SECTIONS,
    incidentTypes: CIVIL_INCIDENTS,
    suggestedJurisdictions: ["US-MIL", "US-FED", "PRIMARY"],
    rightsAdvisement: "Article 31(b), UCMJ for service members; Miranda for civilians in custody",
    notes: "Installation and service-specific orders come from your command, not this app.",
    source: "built-in",
  },
  civilian("dod_civilian", "DoD civilian police", { officer: "Officer", agency: "installation police department", supervisor: "Watch Commander" }, {
    suggestedJurisdictions: ["US-FED", "US-MIL", "PRIMARY"],
    rightsAdvisement: "Article 31(b), UCMJ when questioning service members; Miranda for civilians in custody",
    notes: "Jurisdiction on an installation depends on its federal jurisdiction type — verify with your legal office.",
  }),
  civilian("tribal", "Tribal law enforcement", { agency: "tribal police department" }, {
    suggestedJurisdictions: ["PRIMARY", "US-FED"],
    notes: "Tribal codes and cross-deputization agreements vary by nation; add your tribal code references in Law Lookup.",
  }),
  civilian("campus", "Campus police", { agency: "campus police department" }, {
    incidentTypes: ["theft", "welfare_check", "found_property", "lost_property", "suspicious", "assault", "property_damage", "public_assist", "traffic_crash", "supplemental"],
    notes: "Clery Act reporting may apply to your institution — confirm with your compliance office.",
  }),
  civilian("conservation", "Conservation law enforcement", { officer: "Officer", agency: "wildlife agency", report: "Incident Report" }, {
    incidentTypes: ["suspicious", "public_assist", "property_damage", "theft", "traffic_crash", "supplemental"],
  }),
  civilian("other", "Other law enforcement", {}),
];

export function packForAgencyType(agencyTypeLabel: string): AgencyPack {
  const lower = agencyTypeLabel.toLowerCase();
  return BUILT_IN_PACKS.find((p) => p.label.toLowerCase() === lower) ?? BUILT_IN_PACKS[BUILT_IN_PACKS.length - 1];
}

/** Merge an imported department pack over a base pack, validating shapes. */
export function importPack(base: AgencyPack, raw: unknown): { pack: AgencyPack; warnings: string[] } {
  const warnings: string[] = [];
  if (typeof raw !== "object" || raw === null) throw new Error("Pack must be a JSON object");
  const r = raw as Record<string, unknown>;
  const pack: AgencyPack = { ...base, terms: { ...base.terms }, source: "imported" };
  if (typeof r.label === "string") pack.label = r.label;
  if (typeof r.id === "string") pack.id = r.id;
  if (r.terms && typeof r.terms === "object") {
    for (const [k, v] of Object.entries(r.terms as Record<string, unknown>)) {
      if (k in pack.terms && typeof v === "string" && v.trim()) (pack.terms as Record<string, string>)[k] = v.trim();
      else warnings.push(`Ignored term "${k}"`);
    }
  }
  for (const key of ["reportSections", "incidentTypes", "suggestedJurisdictions"] as const) {
    const v = r[key];
    if (v === undefined) continue;
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) pack[key] = v as string[];
    else warnings.push(`Ignored ${key}: must be a list of text`);
  }
  if (typeof r.notes === "string") pack.notes = r.notes;
  if (r.requiredItems !== undefined) {
    if (Array.isArray(r.requiredItems) && r.requiredItems.every((x) => typeof x === "string")) pack.requiredItems = r.requiredItems as string[];
    else warnings.push("Ignored requiredItems: must be a list of text");
  }
  return { pack, warnings };
}

/** Replace {officer}, {agency}, {report} ... placeholders with the pack's wording. */
export function term(text: string, t: Terms): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in t ? (t as Record<string, string>)[k] : m));
}
