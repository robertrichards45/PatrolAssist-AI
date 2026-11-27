import { K, readKey, writeKey } from "./store";

/** Aggregate activity counts only — never details about members of the public. */
export type ActivityLog = Record<string, Record<string, number>>; // month (YYYY-MM) -> category -> count

export async function recordActivity(category: string, n = 1): Promise<void> {
  const month = new Date().toISOString().slice(0, 7);
  const log = await readKey<ActivityLog>(K.activity, {});
  const m = { ...(log[month] ?? {}) };
  m[category] = (m[category] ?? 0) + n;
  await writeKey(K.activity, { ...log, [month]: m });
}
