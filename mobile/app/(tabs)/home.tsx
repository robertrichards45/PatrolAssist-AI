import { router } from "expo-router";
import { Text } from "react-native";
import { useAgency, useSettings } from "../../src/context";
import { daysBetween } from "../../src/core/calculators";
import { incidentLabel } from "../../src/core/incidents";
import { CardState, isDue, Mastery, rank, recordUse, Usage, weakest } from "../../src/core/learning";
import { emptyLibrary, LawLibrary, staleDays } from "../../src/core/lawSync";
import { CARDS } from "../../src/core/lessons";
import { COMPETENCIES } from "../../src/core/scenarios";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { Report } from "../../src/reports";
import { K, useStored } from "../../src/store";
import { usePalette } from "../../src/theme";
import { Button, Card, Item, Row, Screen } from "../../src/ui";
import { TOOLS } from "./tools";

type Qual = { id: string; name: string; expires: string };

export default function Home() {
  const c = usePalette();
  const { profile, pack } = useAgency();
  const [settings] = useSettings();
  const [reports] = useStored<Report[]>(K.reports, []);
  const [quals] = useStored<Qual[]>(K.quals, []);
  const [cards] = useStored<Record<string, CardState>>(K.cards, {});
  const [mastery] = useStored<Mastery>(K.mastery, {});
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary());
  const [usage, setUsage] = useStored<Usage>(K.usage, {});
  const names = (profile?.jurisdictions ?? []).map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  const today = new Date().toISOString().slice(0, 10);
  const expiring = quals.filter((q) => q.expires && daysBetween(today, q.expires) <= 30).sort((a, b) => a.expires.localeCompare(b.expires));
  const drafts = reports.filter((r) => r.status === "draft").slice(0, 3);
  const due = CARDS.filter((x) => !cards[x.id] || isDue(cards[x.id])).length;
  const weak = weakest(mastery, [...COMPETENCIES], 1)[0];
  const stale = staleDays(lib);
  const lawChanged = Object.values(lib.entries).filter((e) => e.changedAt && !e.reviewed).length;
  const quick = rank(TOOLS.map((t) => t.id), Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("tool:")).map(([k, v]) => [k.slice(5), v]))).slice(0, 4);
  const hour = new Date().getHours();

  return (
    <Screen>
      <Text style={{ color: c.text, fontSize: 24, fontWeight: "700" }}>{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}{settings.officerName ? `, ${pack.terms.officer} ${settings.officerName}` : ""}</Text>
      <Text style={{ color: c.muted, fontSize: 14 }}>Your Partner on Every Shift.</Text>
      <Card title={`${names[0] ?? "No jurisdiction"} · ${pack.label}`} body={names.length > 1 ? `Also: ${names.slice(1).join(", ")}` : undefined} onPress={() => router.push("/settings")} />
      <Button label="Ask PatrolAssist" onPress={() => router.push("/assistant")} />
      <Row wrap>
        {quick.map((id) => { const t = TOOLS.find((x) => x.id === id)!; return <Button key={id} small kind="ghost" label={t.title} onPress={() => { setUsage((u) => recordUse(u, `tool:${id}`)); router.push(t.href as never); }} />; })}
      </Row>
      {(lawChanged > 0 || stale === null || stale > 7) && (
        <Card tone="warn" title={lawChanged ? `${lawChanged} law change(s) to review` : stale === null ? "Download your law library" : `Law library last updated ${stale} days ago`} onPress={() => router.push("/law")} />
      )}
      {expiring.map((q) => { const d = daysBetween(today, q.expires); return <Card key={q.id} tone="warn" title={q.name} badge={d < 0 ? "Expired" : `${d} days left`} onPress={() => router.push("/quals")} />; })}
      {drafts.length > 0 && (
        <>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "600" }}>Unfinished reports</Text>
          {drafts.map((r) => <Item key={r.id} title={incidentLabel(r.w.incidentType)} sub={`${r.w.date} · ${r.w.location || "No location"}`} onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })} />)}
        </>
      )}
      <Card title="Training" body={`${due} lesson card${due === 1 ? "" : "s"} due.${weak ? ` Focus area: ${weak}.` : ""}`} onPress={() => router.push("/training")} />
    </Screen>
  );
}
