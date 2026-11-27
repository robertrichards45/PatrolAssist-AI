/** Professional calculators. Overtime rules differ by agency, so thresholds are inputs. */
export function minutesBetween(start: string, end: string): number {
  const p = (t: string) => { const [h, m] = t.split(":").map(Number); if (isNaN(h) || isNaN(m)) throw new Error("Use HH:MM"); return h * 60 + m; };
  let d = p(end) - p(start); if (d < 0) d += 24 * 60; // crosses midnight
  return d;
}
export const hoursText = (mins: number) => `${Math.floor(mins / 60)} h ${mins % 60} min (${(mins / 60).toFixed(2)} h)`;

export function overtime(hoursWorked: number, threshold: number, rate: number, multiplier = 1.5) {
  const regular = Math.min(hoursWorked, threshold), ot = Math.max(0, hoursWorked - threshold);
  return { regular, ot, regularPay: +(regular * rate).toFixed(2), otPay: +(ot * rate * multiplier).toFixed(2), total: +(regular * rate + ot * rate * multiplier).toFixed(2) };
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
}
export function addDays(a: string, n: number): string {
  const d = new Date(a + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export const to24h = (t: string) => {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i); if (!m) throw new Error("Use h:mm AM/PM");
  let h = Number(m[1]) % 12; if (m[3].toLowerCase() === "pm") h += 12; return `${String(h).padStart(2, "0")}${m[2]}`;
};
export const mphToKph = (x: number) => +(x * 1.609344).toFixed(1);
export const kphToMph = (x: number) => +(x / 1.609344).toFixed(1);
export const feetToMeters = (x: number) => +(x * 0.3048).toFixed(2);
export const metersToFeet = (x: number) => +(x / 0.3048).toFixed(2);
/** Distance covered per second at a given speed — useful when describing reaction distance. */
export const feetPerSecond = (mph: number) => +(mph * 1.46667).toFixed(1);
