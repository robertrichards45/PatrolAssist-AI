import { router } from "expo-router";
import { Tool, TOOLS } from "../../src/tools";
import { View } from "react-native";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { K, useStored } from "../../src/store";

import { Grid, P, Screen, Section, Tile } from "../../src/ui";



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
