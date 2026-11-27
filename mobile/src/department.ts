import * as Notifications from "expo-notifications";
import { api, DEFAULT_SETTINGS, Policy, Settings } from "./api";
import { importPack, packForAgencyType } from "./core/agency";
import { loadProfile } from "./profile";
import { K, readKey, writeKey } from "./store";

export type Department = { id: number; name: string; role: string; joinedAt: string } | null;
export type PolicyLibrary = { lastSync: string | null; policies: (Policy & { unread?: boolean })[] };
export const DEPT_KEY = "department";
export const POLICY_KEY = "policy_library";

/** Pull the department's pack and policies. Runs on app open; quiet on failure. */
export async function syncDepartment(): Promise<void> {
  const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
  if (!s.serverUrl || !s.token) return;
  try {
    const { orgs } = await api.orgsMine();
    const org = orgs[0];
    if (!org) { await writeKey<Department>(DEPT_KEY, null); return; }
    await writeKey<Department>(DEPT_KEY, { id: org.id, name: org.name, role: org.role, joinedAt: new Date().toISOString() });
    if (org.pack && Object.keys(org.pack).length) {
      const profile = await loadProfile();
      const { pack } = importPack(packForAgencyType(org.agency_type || profile?.agencyType || ""), org.pack);
      await writeKey(K.pack, pack);
    }
    const lib = await readKey<PolicyLibrary>(POLICY_KEY, { lastSync: null, policies: [] });
    const res = await api.policies(org.id, lib.lastSync);
    const prev = new Map(lib.policies.map((p) => [p.number, p]));
    const changed = res.policies.filter((p) => !prev.has(p.number) || prev.get(p.number)!.version !== p.version);
    const policies = res.policies.map((p) => ({ ...p, unread: changed.some((c) => c.number === p.number) || !!prev.get(p.number)?.unread }));
    await writeKey<PolicyLibrary>(POLICY_KEY, { lastSync: res.server_time, policies });
    if (lib.lastSync && changed.length && s.notificationsOn) {
      await Notifications.scheduleNotificationAsync({ content: { title: `${org.name}: ${changed.length} policy update${changed.length > 1 ? "s" : ""}`, body: changed.slice(0, 3).map((p) => `${p.number} ${p.title}`).join(", ") }, trigger: null });
    }
  } catch { /* offline or signed out: the screens show status */ }
}
