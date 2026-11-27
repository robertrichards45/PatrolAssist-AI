import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";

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

const KEY = "officer_profile_v1";

export async function loadProfile(): Promise<OfficerProfile | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as OfficerProfile) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(p: OfficerProfile): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(p));
}

export async function clearProfile(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

export function useProfile() {
  const [profile, setProfile] = useState<OfficerProfile | null | undefined>(undefined);
  const reload = useCallback(() => {
    loadProfile().then(setProfile);
  }, []);
  useEffect(reload, [reload]);
  return { profile, reload };
}
