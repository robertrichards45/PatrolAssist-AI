import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { INCIDENT_ICONS, incidentLabel } from "../../src/core/incidents";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { useAgency } from "../../src/context";
import { newReport, Report } from "../../src/reports";
import { K, uid, useStored } from "../../src/store";
import { Empty, Group, GroupRow, IconName, Screen } from "../../src/ui";

const SHOWN = 5;

export default function Reports() {
  const { pack } = useAgency();
  const [reports, setReports] = useStored<Report[]>(K.reports, []);
  const [usage, setUsage] = useStored<Usage>(K.usage, {});
  const [all, setAll] = useState(false);
  // Most-used types first; the rest stay one tap away under "More types".
  const types = rank(pack.incidentTypes, Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("incident:")).map(([k, v]) => [k.slice(9), v])));
  const shown = all ? types : types.slice(0, SHOWN);

  function start(t: string) {
    const r = newReport(uid(), t);
    setReports((prev) => [r, ...prev]);
    setUsage((u) => recordUse(u, `incident:${t}`));
    router.push({ pathname: "/reports/[id]", params: { id: r.id } });
  }

  const drafts = reports.filter((r) => r.status !== "final");
  const finals = reports.filter((r) => r.status === "final");
  const row = (r: Report) => (
    <GroupRow key={r.id} icon={(INCIDENT_ICONS[r.w.incidentType] ?? "document-text-outline") as IconName}
      title={`${incidentLabel(r.w.incidentType)}${r.w.caseNumber ? ` · ${r.w.caseNumber}` : ""}`}
      sub={`${r.w.date} · ${r.w.location || "No location yet"}`}
      onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })}
      onLongPress={() => Alert.alert("Delete report?", "This can't be undone.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => setReports((p) => p.filter((x) => x.id !== r.id)) }])} />
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: `${pack.terms.report}s` }} />
      <Group title={`New ${pack.terms.report.toLowerCase()}`}>
        {shown.map((t) => <GroupRow key={t} icon={(INCIDENT_ICONS[t] ?? "document-text-outline") as IconName} title={incidentLabel(t)} onPress={() => start(t)} />)}
        {types.length > SHOWN ? <GroupRow icon={all ? "chevron-up" : "ellipsis-horizontal"} title={all ? "Fewer types" : `More types (${types.length - SHOWN})`} onPress={() => setAll(!all)} /> : null}
      </Group>
      {drafts.length ? <Group title="Drafts">{drafts.map(row)}</Group> : null}
      {finals.length ? <Group title="Final">{finals.map(row)}</Group> : null}
      {reports.length === 0 ? <Empty icon="document-text-outline" title="No reports yet" text="Choose an incident type to start. Your facts become a narrative you review and sign." /> : null}
    </Screen>
  );
}
