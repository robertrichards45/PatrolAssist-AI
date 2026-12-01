import { router } from "expo-router";
import { View } from "react-native";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { K, useStored } from "../../src/store";
import { HueKey } from "../../src/theme";
import { Grid, IconName, P, Screen, Section, Tile } from "../../src/ui";

type Tool = { id: string; title: string; sub: string; href: string; icon: IconName; group: "Field" | "Reference" | "Training" | "Admin"; hue: HueKey };

export const TOOLS: Tool[] = [
  { id: "reports", title: "Report Writer", sub: "Facts to narrative to signed PDF", href: "/reports", icon: "document-text", group: "Field", hue: "blue" },
  { id: "incidents", title: "Incident Guide", sub: "What to document, by call type", href: "/incidents", icon: "clipboard", group: "Field", hue: "violet" },
  { id: "diagram", title: "Diagrams", sub: "Crash and scene sketches", href: "/diagram", icon: "car-sport", group: "Field", hue: "cyan" },
  { id: "statements", title: "Statements", sub: "Witness and victim statements, signed", href: "/statements", icon: "create", group: "Field", hue: "rose" },
  { id: "scanner", title: "Scanner", sub: "Photograph documents to PDF", href: "/scanner", icon: "scan", group: "Field", hue: "green" },
  { id: "forms", title: "Forms", sub: "Templates and your own forms", href: "/forms", icon: "folder-open", group: "Field", hue: "slate" },
  { id: "law", title: "Law Lookup", sub: "Official law, kept current", href: "/law", icon: "library", group: "Reference", hue: "amber" },
  { id: "policies", title: "Policy Library", sub: "Your department's policies", href: "/policies", icon: "shield-checkmark", group: "Reference", hue: "cyan" },
  { id: "calc", title: "Calculators", sub: "Shift, overtime, dates, units", href: "/calc", icon: "calculator", group: "Reference", hue: "slate" },
  { id: "training", title: "Training", sub: "Scenarios and lesson review", href: "/training", icon: "school", group: "Training", hue: "green" },
  { id: "quals", title: "Qualifications", sub: "Certifications and reminders", href: "/quals", icon: "ribbon", group: "Training", hue: "amber" },
  { id: "notebook", title: "Shift Notebook", sub: "Notes, court dates, follow-ups", href: "/notebook", icon: "journal", group: "Admin", hue: "violet" },
  { id: "activity", title: "My Activity", sub: "Monthly and yearly counts", href: "/activity", icon: "stats-chart", group: "Admin", hue: "blue" },
  { id: "department", title: "Department", sub: "Join your agency", href: "/department", icon: "people", group: "Admin", hue: "cyan" },
  { id: "settings", title: "Settings", sub: "Agency pack, server, privacy", href: "/settings", icon: "settings", group: "Admin", hue: "slate" },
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
      {groups.map((g) => (
        <View key={g} style={{ gap: 10 }}>
          <Section>{g === "Field" ? "In the field" : g}</Section>
          <Grid>
            {rank(TOOLS.filter((t) => t.group === g).map((t) => t.id), toolUsage).map((id) => {
              const t = TOOLS.find((x) => x.id === id)!;
              return <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} hue={t.hue} onPress={() => open(t)} />;
            })}
          </Grid>
        </View>
      ))}
    </Screen>
  );
}
