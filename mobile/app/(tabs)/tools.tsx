import { router } from "expo-router";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { K, useStored } from "../../src/store";
import { Item, P, Screen } from "../../src/ui";

export const TOOLS = [
  { id: "reports", title: "Report Writer", sub: "Facts → narrative → quality review → PDF", href: "/reports" },
  { id: "incidents", title: "Incident Guide", sub: "What to document, by incident type", href: "/incidents" },
  { id: "law", title: "Law Lookup", sub: "Verified laws for your jurisdictions, updated as they change", href: "/law" },
  { id: "training", title: "Training", sub: "Adaptive scenarios and lesson review", href: "/training" },
  { id: "quals", title: "Qualifications", sub: "Certifications with expiration reminders", href: "/quals" },
  { id: "forms", title: "Forms", sub: "Generic, agency and custom templates", href: "/forms" },
  { id: "diagram", title: "Diagrams", sub: "Crash and scene sketches", href: "/diagram" },
  { id: "statements", title: "Statements", sub: "Signed statements (demonstration mode)", href: "/statements" },
  { id: "scanner", title: "Scanner", sub: "Photograph documents into a PDF", href: "/scanner" },
  { id: "notebook", title: "Shift Notebook", sub: "Notes, court dates, follow-ups", href: "/notebook" },
  { id: "activity", title: "My Activity", sub: "Monthly and yearly counts", href: "/activity" },
  { id: "calc", title: "Calculators", sub: "Shift, overtime, dates, conversions", href: "/calc" },
  { id: "department", title: "Department", sub: "Join your agency, get its policies and wording", href: "/department" },
  { id: "policies", title: "Policy Library", sub: "Your department's approved policies", href: "/policies" },
  { id: "settings", title: "Settings", sub: "Agency pack, server, privacy, feedback", href: "/settings" },
] as const;

export default function Tools() {
  const [usage, setUsage] = useStored<Usage>(K.usage, {});
  const order = rank(TOOLS.map((t) => t.id), Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("tool:")).map(([k, v]) => [k.slice(5), v])));
  return (
    <Screen>
      <P muted small>Tools you use most move to the top.</P>
      {order.map((id) => {
        const t = TOOLS.find((x) => x.id === id)!;
        return <Item key={t.id} title={t.title} sub={t.sub} onPress={() => { setUsage((u) => recordUse(u, `tool:${t.id}`)); router.push(t.href as never); }} />;
      })}
    </Screen>
  );
}
