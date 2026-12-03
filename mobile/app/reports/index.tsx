import { router, Stack } from "expo-router";
import { ToolHero } from "../../src/premium";
import { useState } from "react";
import { Alert } from "react-native";
import { INCIDENT_ICONS, incidentLabel } from "../../src/core/incidents";
import { rank, recordUse, Usage } from "../../src/core/learning";
import { useAgency } from "../../src/context";
import { newReport, Report } from "../../src/reports";
import { K, uid, useStored } from "../../src/store";
import { Empty, Grid, Group, GroupRow, IconName, Screen, Section, Tile } from "../../src/ui";
import type { HueKey } from "../../src/theme";

// One color per kind of call, so the type reads at a glance.
const HUE_FOR: Record<string, HueKey> = { traffic_crash: "cyan", theft: "amber", property_damage: "rose", domestic: "violet", assault: "rose", burglary: "amber", dui: "blue", trespass: "green", welfare_check: "green", suspicious: "slate", found_property: "green", lost_property: "slate", public_assist: "blue", supplemental: "slate" };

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
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="reports" title={`${pack.terms.report}s`} stat={drafts.length || undefined} statLabel={drafts.length === 1 ? "draft" : "drafts"} />
      <Section>{`Start a new ${pack.terms.report.toLowerCase()}`}</Section>
        <Grid>
          {shown.map((t) => <Tile key={t} icon={(INCIDENT_ICONS[t] ?? "document-text-outline") as IconName} hue={HUE_FOR[t] ?? "blue"} title={incidentLabel(t)} sub="Start report" onPress={() => start(t)} />)}
          {types.length > SHOWN ? <Tile icon={all ? "chevron-up" : "apps"} hue="slate" title={all ? "Fewer types" : "More types"} sub={all ? "" : `${types.length - SHOWN} more`} onPress={() => setAll(!all)} /> : null}
        </Grid>
      {drafts.length ? <Group title="Drafts">{drafts.map(row)}</Group> : null}
      {finals.length ? <Group title="Final">{finals.map(row)}</Group> : null}
      {reports.length === 0 ? <Empty icon="document-text-outline" title="No reports yet" text="Choose an incident type to start. Your facts become a narrative you review and sign." /> : null}
    </Screen>
  );
}
