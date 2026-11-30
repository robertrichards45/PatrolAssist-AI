import { router, Stack } from "expo-router";
import { Alert } from "react-native";
import { incidentLabel } from "../../src/core/incidents";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { useAgency } from "../../src/context";
import { newReport, Report } from "../../src/reports";
import { K, uid, useStored } from "../../src/store";
import { Card, Chips, Empty, H, Item, Screen } from "../../src/ui";
import { useState } from "react";

export default function Reports() {
  const { pack } = useAgency();
  const [reports, setReports] = useStored<Report[]>(K.reports, []);
  const [usage, setUsage] = useStored<Usage>(K.usage, {});
  const [type, setType] = useState<string | null>(null);
  const types = rank(pack.incidentTypes, Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("incident:")).map(([k, v]) => [k.slice(9), v])));

  function start(t: string) {
    const r = newReport(uid(), t);
    setReports((prev) => [r, ...prev]);
    setUsage((u) => recordUse(u, `incident:${t}`));
    router.push({ pathname: "/reports/[id]", params: { id: r.id } });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: `${pack.terms.report}s` }} />
      <Card title={`New ${pack.terms.report.toLowerCase()}`} body="Pick the incident type. Your most-used types move to the front.">
        <Chips options={types} value={type} onChange={(t) => { setType(t); start(t); }} labels={Object.fromEntries(types.map((t) => [t, incidentLabel(t)]))} />
      </Card>
      <H>Saved work</H>
      {reports.length === 0 ? <Empty icon="document-text-outline" title="No reports yet" text="Pick an incident type above to start. Your facts become a narrative you review and sign." /> : reports.map((r) => (
        <Item key={r.id} title={`${incidentLabel(r.w.incidentType)}${r.w.caseNumber ? ` · ${r.w.caseNumber}` : ""}`}
          sub={`${r.w.date} · ${r.w.location || "No location yet"}`} right={r.status === "final" ? "Final" : "Draft"}
          onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })}
          onLongPress={() => Alert.alert("Delete report?", "This can't be undone.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => setReports((p) => p.filter((x) => x.id !== r.id)) }])} />
      ))}
    </Screen>
  );
}
