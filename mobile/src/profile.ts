import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";

import { AGENCY_TYPES, ROLES } from "./profile-data";
export { AGENCY_TYPES, ROLES };
export type { OfficerProfile } from "./profile-data";
import type { OfficerProfile } from "./profile-data";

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
