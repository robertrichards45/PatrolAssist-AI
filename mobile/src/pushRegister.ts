import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { api, DEFAULT_SETTINGS, Settings } from "./api";
import { loadProfile } from "./profile";
import { K, readKey } from "./store";

/** Registers this phone for server push (law and policy changes) when signed in.
 *  Needs an Expo project ID and an Apple push entitlement — sideloaded free-Apple-ID builds
 *  can't receive remote push, so the app also checks for changes every time it opens. */
export async function registerPush(): Promise<void> {
  try {
    const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    if (!s.serverUrl || !s.token || !s.notificationsOn || !projectId) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && !(await Notifications.requestPermissionsAsync()).granted) return;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    const profile = await loadProfile();
    await api.registerPush(data, profile?.jurisdictions ?? []);
  } catch { /* push is optional */ }
}
