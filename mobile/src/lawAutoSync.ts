import * as Notifications from "expo-notifications";
import { api, DEFAULT_SETTINGS, Settings } from "./api";
import { applyUpdates, emptyLibrary, LawLibrary, staleDays } from "./core/lawSync";
import { loadProfile } from "./profile";
import { K, readKey, writeKey } from "./store";

/**
 * Runs when the app opens or returns to the foreground: if a server is set and the
 * library is more than 6 hours old, pull verified changes and notify the officer
 * about laws that changed in their jurisdictions. Fails quietly (the Law screen shows freshness).
 */
export async function autoSyncLaw(): Promise<{ added: number; changed: number } | null> {
  const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
  const profile = await loadProfile();
  if (!s.serverUrl || !profile?.jurisdictions.length) return null;
  const lib = await readKey<LawLibrary>(K.lawLibrary, emptyLibrary(profile.jurisdictions));
  const sameJuris = lib.jurisdictions.join() === profile.jurisdictions.join();
  if (sameJuris && lib.lastSync && Date.now() - Date.parse(lib.lastSync) < 6 * 3600_000) return null;
  try {
    // If the officer changed jurisdictions, download everything for the new set.
    const res = await api.lawChanges(profile.jurisdictions, sameJuris ? lib.lastSync : null);
    const { library, added, changed } = applyUpdates({ ...lib, jurisdictions: profile.jurisdictions }, res.versions, res.server_time);
    await writeKey(K.lawLibrary, library);
    if (changed.length && s.notificationsOn && staleDays(lib) !== null) {
      await Notifications.scheduleNotificationAsync({
        content: { title: `${changed.length} law change${changed.length > 1 ? "s" : ""} in your jurisdictions`, body: changed.slice(0, 3).map((k) => k.split("|")[1]).join(", ") + " — tap to review in Law Lookup." },
        trigger: null,
      });
    }
    return { added: added.length, changed: changed.length };
  } catch {
    return null;
  }
}
