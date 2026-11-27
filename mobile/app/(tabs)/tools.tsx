import { Planned, Screen } from "../../src/ui";

const TOOLS: [string, string, string][] = [
  ["Law Lookup", "State, federal and military references with official citations.", "Phase 2–4"],
  ["Report Writer", "AI narrative from notes, dictation or 5W input.", "Phase 4"],
  ["Report Review", "Completeness, chronology and consistency check.", "Phase 4"],
  ["5W Builder", "Who, what, when, where, why, how — with attribution.", "Phase 4"],
  ["Incident Guide", "Documentation steps by incident type and jurisdiction.", "Phase 4"],
  ["Forms Library", "Public official forms and your own templates.", "Phase 4"],
  ["Qualifications", "Certification tracking with renewal reminders.", "Phase 4"],
  ["FTO Simulator", "Fictional scenario training with feedback.", "Phase 5"],
  ["Accident Diagrams", "Touch diagram editor with PDF export.", "Phase 5"],
];

export default function Tools() {
  return (
    <Screen>
      {TOOLS.map(([t, b, p]) => (
        <Planned key={t} title={t} body={b} phase={p} />
      ))}
    </Screen>
  );
}
