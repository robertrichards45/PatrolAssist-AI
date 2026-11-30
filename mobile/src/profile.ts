import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

import { AGENCY_TYPES, ROLES } from "./profile-data";
export { AGENCY_TYPES, ROLES };
export type { OfficerProfile } from "./profile-data";
import type { OfficerProfile } from "./profile-data";

const KEY = "officer_profile_v1";

// Phones keep the profile in the Keychain/Keystore. The web preview has neither, so it uses browser storage.
const web = Platform.OS === "web";
const store = {
  get: (k: string) => (web ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (web ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (web ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

export async function loadProfile(): Promise<OfficerProfile | null> {
  try {
    const raw = await store.get(KEY);
    return raw ? (JSON.parse(raw) as OfficerProfile) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(p: OfficerProfile): Promise<void> {
  await store.set(KEY, JSON.stringify(p));
}

export async function clearProfile(): Promise<void> {
  await store.del(KEY);
}

export function useProfile() {
  const [profile, setProfile] = useState<OfficerProfile | null | undefined>(undefined);
  const reload = useCallback(() => {
    loadProfile().then(setProfile);
  }, []);
  useEffect(reload, [reload]);
  return { profile, reload };
}
