/**
 * The officer's current shift: when it started and what they've done since. Only counts are
 * kept, never details about people. A shift left running more than 16 hours is treated as
 * forgotten, so the duty card doesn't show a two-day clock.
 */
export type Shift = { start?: string; lookups: number };
export const NO_SHIFT: Shift = { lookups: 0 };
export const MAX_SHIFT_HOURS = 16;

export function onDuty(s: Shift, now = Date.now()): boolean {
  if (!s.start) return false;
  const t = Date.parse(s.start);
  return !isNaN(t) && now >= t && now - t < MAX_SHIFT_HOURS * 3600_000;
}

/** "03:42:18" for the time since the shift started. */
export function elapsed(s: Shift, now = Date.now()): string {
  if (!onDuty(s, now)) return "00:00:00";
  const sec = Math.floor((now - Date.parse(s.start!)) / 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(sec / 3600))}:${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`;
}

export const startShift = (now = new Date()): Shift => ({ start: now.toISOString(), lookups: 0 });
export const endShift = (): Shift => ({ ...NO_SHIFT });
export const addLookup = (s: Shift, now = Date.now()): Shift => (onDuty(s, now) ? { ...s, lookups: s.lookups + 1 } : s);

/** Reports started since the shift began. */
export function reportsThisShift(s: Shift, reports: { createdAt: string }[], now = Date.now()): number {
  if (!onDuty(s, now)) return 0;
  const t = Date.parse(s.start!);
  return reports.filter((r) => Date.parse(r.createdAt) >= t).length;
}
