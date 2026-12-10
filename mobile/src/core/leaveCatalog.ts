/** Read-only pilot leave configuration client. No local cache or employee records.
 * Transport must be bound to the current authenticated session. No implicit activation.
 */
export type LeaveCategory = {
  code: string; version: number; label: string; unit: "hours" | "days";
  increment: string; bucket: string; effective: string; policy_reference: string; enabled: boolean;
};
export type LeaveCatalog = { org_id: number; as_of: string; categories: LeaveCategory[] };
export type CatalogTransport = (path: string, signal?: AbortSignal) => Promise<unknown>;

export class CatalogResponseError extends Error {
  constructor() { super("Invalid leave configuration response. Refresh or contact your administrator."); this.name = "CatalogResponseError"; }
}
function requireValue(ok: unknown): asserts ok { if (!ok) throw new CatalogResponseError(); }
function object(x: unknown): Record<string, unknown> {
  requireValue(x !== null && typeof x === "object" && !Array.isArray(x));
  return x as Record<string, unknown>;
}
function text(x: unknown, max: number): string {
  requireValue(typeof x === "string" && x.trim().length > 0 && x.length <= max);
  return x;
}
function code(x: unknown): string {
  const s = text(x, 60); requireValue(/^[a-z][a-z0-9_-]{0,59}$/.test(s)); return s;
}
function integer(x: unknown, max = 2147483647): number {
  requireValue(typeof x === "number" && Number.isSafeInteger(x) && x >= 1 && x <= max); return x;
}
export function isoDay(x: unknown): string {
  const s = text(x, 10);
  requireValue(/^\d{4}-\d{2}-\d{2}$/.test(s) && s.slice(0, 4) !== "0000");
  const d = new Date(s + "T00:00:00Z");
  requireValue(Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s); return s;
}
export function exactIncrement(x: unknown): string {
  const s = text(x, 15);
  requireValue(/^[0-9]{1,10}(?:\.[0-9]{1,4})?$/.test(s) && /[1-9]/.test(s));
  return s;
}
function category(x: unknown): LeaveCategory {
  const c = object(x);
  const unit = c.unit; requireValue(unit === "hours" || unit === "days");
  const enabled = c.enabled; requireValue(typeof enabled === "boolean");
  return {
    code: code(c.code), version: integer(c.version), label: text(c.label,160),
    unit, increment: exactIncrement(c.increment), bucket: code(c.bucket),
    effective: isoDay(c.effective), policy_reference: text(c.policy_reference,300), enabled,
  };
}
export function decodeLeaveCatalog(value: unknown, org: number, day: string): LeaveCatalog {
  integer(org); isoDay(day);
  const obj = object(value);
  requireValue(obj.org_id === org && obj.as_of === day && Array.isArray(obj.categories));
  const seen = new Set<string>();
  const categories = obj.categories.map((value: unknown) => {
    const c = category(value);
    requireValue(c.enabled && c.effective <= day && !seen.has(c.code));
    seen.add(c.code); return c;
  });
  return { org_id: org, as_of: day, categories };
}
export async function readLeaveCatalog(transport: CatalogTransport, org: number, day: string, signal?: AbortSignal): Promise<LeaveCatalog> {
  integer(org); isoDay(day);
  const path = "/v1/orgs/" + org + "/leave-categories?as_of=" + encodeURIComponent(day);
  return decodeLeaveCatalog(await transport(path, signal), org, day);
}
