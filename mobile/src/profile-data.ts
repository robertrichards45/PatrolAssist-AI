export const AGENCY_TYPES = [
  "Municipal police", "Sheriff's department", "State police", "Highway patrol",
  "Federal law enforcement", "Military police", "DoD civilian police", "Tribal law enforcement",
  "Campus police", "Conservation law enforcement", "Other law enforcement",
] as const;

export const ROLES = [
  "Recruit", "Officer", "Deputy", "Investigator", "Detective", "Corporal", "Sergeant",
  "Lieutenant", "Captain", "Field training officer", "Instructor", "Command staff",
] as const;

export type OfficerProfile = {
  agencyType: (typeof AGENCY_TYPES)[number];
  role: (typeof ROLES)[number];
  /** Primary first, then any additional reference jurisdictions (e.g. US-GA, US-FED, US-MIL). */
  jurisdictions: string[];
};

