import * as Clipboard from "expo-clipboard";
import { Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { ActivityLog, recordActivity } from "../src/activity";
import { incidentLabel } from "../src/core/incidents";
import { K, useStored } from "../src/store";
import { Button, Card, Chips, Empty, Field, H, P, Row, Screen } from "../src/ui";

const label = (k: string) => {
  const [kind, rest] = k.split(":");
  if (kind === "report") return `Reports: ${incidentLabel(rest)}`;
  if (kind === "training") return rest === "card" ? "Lesson cards reviewed" : "Training scenarios";
  if (kind === "law") return "Law lookups";
  if (kind === "custom") return rest;
  return k;
};

export default function Activity() {
  const [log] = useStored<ActivityLog>(K.activity, {});
  const months = Object.keys(log).sort().reverse();
  const [month, setMonth] = useState(months[0] ?? new Date().toISOString().slice(0, 7));
  const [custom, setCustom] = useState("");
  const year = month.slice(0, 4);
  const yearTotals: Record<string, number> = {};
  for (const m of months.filter((x) => x.startsWith(year))) for (const [k, v] of Object.entries(log[m])) yearTotals[k] = (yearTotals[k] ?? 0) + v;
  const summary = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${label(k)}: ${v}`).join("\n");

  return (
    <Screen>
      <Stack.Screen options={{ title: "My activity" }} />
      <P muted small>Counts only, recorded automatically when you finish reports and training, plus anything you log yourself. Nothing about members of the public is stored.</P>
      {months.length > 0 && <Chips options={months} value={month} onChange={setMonth} />}
      {log[month] ? <Card title={`Month ${month}`} body={summary(log[month])} /> : <Empty icon="stats-chart-outline" title="Nothing logged this month" text="Finished reports and training count here automatically. Add anything else below." />}
      {Object.keys(yearTotals).length > 0 && <Card title={`Year ${year}`} body={summary(yearTotals)} />}
      <H>Log your own activity</H>
      <Field label="Category" value={custom} onChangeText={setCustom} placeholder="e.g. Traffic stops, Calls for service, Community events" />
      <Row>
        <Button small label="+1" disabled={!custom.trim()} onPress={() => recordActivity(`custom:${custom.trim()}`)} />
        <Button small kind="ghost" label="Copy year summary" onPress={async () => { await Clipboard.setStringAsync(`Activity ${year}\n${summary(yearTotals)}`); Alert.alert("Copied"); }} />
      </Row>
    </Screen>
  );
}
