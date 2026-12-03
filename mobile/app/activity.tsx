import * as Clipboard from "expo-clipboard";
import { ToolHero } from "../src/premium";
import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { ActivityLog, recordActivity } from "../src/activity";
import { incidentLabel } from "../src/core/incidents";
import { K, useStored } from "../src/store";
import { elevation, HueKey, usePalette } from "../src/theme";
import { Button, Chips, Empty, Field, Glyph, Group, GroupRow, IconName, P, Screen, Section, tap, Text } from "../src/ui";

const label = (k: string) => {
  const [kind, rest] = k.split(":");
  if (kind === "report") return `${incidentLabel(rest)} reports`;
  if (kind === "training") return rest === "card" ? "Lesson cards reviewed" : "Training scenarios";
  if (kind === "law") return "Law lookups";
  if (kind === "custom") return rest;
  return k;
};
const look = (k: string): [IconName, HueKey] => {
  const kind = k.split(":")[0];
  if (kind === "report") return ["document-text", "blue"];
  if (kind === "training") return k.endsWith("card") ? ["layers", "violet"] : ["school", "green"];
  if (kind === "law") return ["search", "amber"];
  return ["add-circle", "cyan"];
};
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric" });

/** One big number with its label, in its category's color. */
function Stat({ k, n }: { k: string; n: number }) {
  const c = usePalette();
  const [icon, hue] = look(k);
  return (
    <View style={[{ flex: 1, minWidth: "46%", backgroundColor: c.card, borderRadius: 20, padding: 14, gap: 10 }, elevation(c)]} accessible accessibilityLabel={`${label(k)}: ${n}`}>
      <Glyph icon={icon} hue={hue} size={36} />
      <View>
        <Text condensed style={{ color: c.text, fontSize: 36, lineHeight: 38, fontWeight: "700" }}>{n}</Text>
        <Text style={{ color: c.muted, fontSize: 13, lineHeight: 17 }} numberOfLines={2}>{label(k)}</Text>
      </View>
    </View>
  );
}

export default function Activity() {
  const c = usePalette();
  const [log] = useStored<ActivityLog>(K.activity, {});
  const thisMonth = new Date().toISOString().slice(0, 7);
  const months = Array.from(new Set([thisMonth, ...Object.keys(log)])).sort().reverse();
  const [month, setMonth] = useState(thisMonth);
  const [custom, setCustom] = useState("");
  const year = month.slice(0, 4);
  const yearTotals: Record<string, number> = {};
  for (const m of months.filter((x) => x.startsWith(year))) for (const [k, v] of Object.entries(log[m] ?? {})) yearTotals[k] = (yearTotals[k] ?? 0) + v;
  const sorted = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const summary = (o: Record<string, number>) => sorted(o).map(([k, v]) => `${label(k)}: ${v}`).join("\n");
  // Categories the officer counts by hand, newest habits first, so logging one is a single tap.
  const mine = Array.from(new Set(months.flatMap((m) => Object.keys(log[m] ?? {})).filter((k) => k.startsWith("custom:")))).slice(0, 8);
  const add = (k: string) => { tap(); void recordActivity(k); };

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="activity" />
      {months.length > 1 && <Chips scroll options={months} labels={Object.fromEntries(months.map((m) => [m, monthName(m)]))} value={month} onChange={setMonth} />}
      {log[month] && Object.keys(log[month]).length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {sorted(log[month]).map(([k, v]) => <Stat key={k} k={k} n={v} />)}
        </View>
      ) : <Empty icon="stats-chart-outline" title={`Nothing logged in ${monthName(month)}`} text="Finished reports, law lookups and training count here automatically. Add anything else below." />}

      <Section>Count it</Section>
      {mine.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {mine.map((k) => (
            <Pressable key={k} onPress={() => add(k)} accessibilityRole="button" accessibilityLabel={`Add one: ${label(k)}`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, backgroundColor: pressed ? c.hues.cyan.solid[0] : c.hues.cyan.soft })}>
              <Text style={{ color: c.hues.cyan.ink, fontSize: 14.5, fontWeight: "700" }}>+1</Text>
              <Text style={{ color: c.text, fontSize: 14.5, fontWeight: "500" }}>{label(k)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Field label="New category" value={custom} onChangeText={setCustom} placeholder="e.g. Traffic stops, Calls for service, Community events" />
      <Button icon="add" label={custom.trim() ? `Count one: ${custom.trim()}` : "Count one"} disabled={!custom.trim()} onPress={() => { add(`custom:${custom.trim()}`); setCustom(""); }} />

      {Object.keys(yearTotals).length > 0 && (
        <>
          <Section>{year} so far</Section>
          <Group>
            {sorted(yearTotals).map(([k, v]) => { const [icon, hue] = look(k); return <GroupRow key={k} icon={icon} hue={hue} title={label(k)} value={String(v)} />; })}
          </Group>
          <Button kind="ghost" icon="copy-outline" label="Copy year summary" onPress={async () => { await Clipboard.setStringAsync(`Activity ${year}\n${summary(yearTotals)}`); Alert.alert("Copied", "Paste it into your evaluation or monthly report."); }} />
        </>
      )}
      <P muted small>Counts only. Nothing about the people involved is recorded.</P>
    </Screen>
  );
}
