import type { FiveW } from "./core/narrative";

export type Report = {
  id: string;
  createdAt: string;
  updatedAt: string;
  w: FiveW;
  narrative: string;
  appDraft: string;        // last text the app (or AI) produced — used to learn the officer's edits
  status: "draft" | "final";
  reviewedByOfficer: boolean;
  /** Changes made by the assistant, newest last, each with the facts as they were before (for undo). */
  revisions?: { at: string; summary: string; before: FiveW }[];
};

export const newReport = (id: string, incidentType: string): Report => ({
  id,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  w: { incidentType, date: new Date().toISOString().slice(0, 10), location: "", caseNumber: "", who: [], facts: [], why: "", actions: [], disposition: "" },
  narrative: "",
  appDraft: "",
  status: "draft",
  reviewedByOfficer: false,
});

/** Everything the officer entered, flattened — the only allowed source for the narrative. */
export function sourceText(r: Report): string {
  const w = r.w;
  return [
    w.incidentType, w.date, w.location, w.caseNumber ?? "", w.why ?? "", w.disposition,
    ...w.who.map((p) => `${p.role} ${p.name} ${p.details ?? ""}`),
    ...w.facts.map((f) => `${f.time ?? ""} ${f.source ?? ""} ${f.text}`),
    ...w.actions,
  ].join("\n");
}
