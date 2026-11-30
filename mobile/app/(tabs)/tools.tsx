import { router } from "expo-router";
import { View } from "react-native";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { K, useStored } from "../../src/store";
import { Grid, IconName, P, Screen, Section, Tile } from "../../src/ui";

type Tool = { id: string; title: string; sub: string; href: string; icon: IconName; group: "Field" | "Reference" | "Training" | "Admin" };

export const TOOLS: Tool[] = [
  { id: "reports", title: "Report Writer", sub: "Facts to narrative to signed PDF", href: "/reports", icon: "document-text", group: "Field" },
  { id: "incidents", title: "Incident Guide", sub: "What to document, by call type", href: "/incidents", icon: "clipboard", group: "Field" },
  { id: "diagram", title: "Diagrams", sub: "Crash and scene sketches", href: "/diagram", icon: "car-sport", group: "Field" },
  { id: "statements", title: "Statements", sub: "Witness and victim statements, signed", href: "/statements", icon: "create", group: "Field" },
  { id: "scanner", title: "Scanner", sub: "Photograph documents to PDF", href: "/scanner", icon: "scan", group: "Field" },
  { id: "forms", title: "Forms", sub: "Templates and your own forms", href: "/forms", icon: "folder-open", group: "Field" },
  { id: "law", title: "Law Lookup", sub: "Official law, kept current", href: "/law", icon: "library", group: "Reference" },
  { id: "policies", title: "Policy Library", sub: "Your department's policies", href: "/policies", icon: "shield-checkmark", group: "Reference" },
  { id: "calc", title: "Calculators", sub: "Shift, overtime, dates, units", href: "/calc", icon: "calculator", group: "Reference" },
  { id: "training", title: "Training", sub: "Scenarios and lesson review", href: "/training", icon: "school", group: "Training" },
  { id: "quals", title: "Qualifications", sub: "Certifications and reminders", href: "/quals", icon: "ribbon", group: "Training" },
  { id: "notebook", title: "Shift Notebook", sub: "Notes, court dates, follow-ups", href: "/notebook", icon: "journal", group: "Admin" },
  { id: "activity", title: "My Activity", sub: "Monthly and yearly counts", href: "/activity", icon: "stats-chart", group: "Admin" },
  { id: "department", title: "Department", sub: "Join your agency", href: "/department", icon: "people", group: "Admin" },
  { id: "settings", title: "Settings", sub: "Agency pack, server, privacy", href: "/settings", icon: "settings", group: "Admin" },
];

export function useOpenTool() {
  const [, setUsage] = useStored<Usage>(K.usage, {});
  return (t: Tool) => { setUsage((u) => recordUse(u, `tool:${t.id}`)); router.push(t.href as never); };
}

export default function Tools() {
  const [usage] = useStored<Usage>(K.usage, {});
  const open = useOpenTool();
  const toolUsage = Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("tool:")).map(([k, v]) => [k.slice(5), v]));
  const groups: Tool["group"][] = ["Field", "Reference", "Training", "Admin"];
  return (
    <Screen>
      <P muted small>The tools you use most move to the front of each group.</P>
      {groups.map((g) => (
        <View key={g} style={{ gap: 10 }}>
          <Section>{g === "Field" ? "In the field" : g}</Section>
          <Grid>
            {rank(TOOLS.filter((t) => t.group === g).map((t) => t.id), toolUsage).map((id) => {
              const t = TOOLS.find((x) => x.id === id)!;
              return <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} onPress={() => open(t)} />;
            })}
          </Grid>
        </View>
      ))}
    </Screen>
  );
}
