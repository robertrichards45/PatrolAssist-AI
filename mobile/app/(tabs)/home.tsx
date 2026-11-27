import { Image } from "react-native";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAgency, useSettings } from "../../src/context";
import { daysBetween } from "../../src/core/calculators";
import { incidentLabel } from "../../src/core/incidents";
import { CardState, isDue, Mastery, rank, Usage, weakest } from "../../src/core/learning";
import { emptyLibrary, LawLibrary } from "../../src/core/lawSync";
import { CARDS } from "../../src/core/lessons";
import { COMPETENCIES } from "../../src/core/scenarios";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { Report } from "../../src/reports";
import { K, useStored } from "../../src/store";
import { usePalette } from "../../src/theme";
import { Badge, Bar, Card, Grid, Hero, Icon, Item, READ_MAX, Section, Tile, useLayout } from "../../src/ui";
import { TOOLS, useOpenTool } from "./tools";

type Qual = { id: string; name: string; expires: string };

export default function Home() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const { profile, pack } = useAgency();
  const [settings] = useSettings();
  const [reports] = useStored<Report[]>(K.reports, []);
  const [quals] = useStored<Qual[]>(K.quals, []);
  const [cards] = useStored<Record<string, CardState>>(K.cards, {});
  const [mastery] = useStored<Mastery>(K.mastery, {});
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary());
  const [usage] = useStored<Usage>(K.usage, {});
  const openTool = useOpenTool();

  const names = (profile?.jurisdictions ?? []).map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  const today = new Date().toISOString().slice(0, 10);
  const expiring = quals.filter((q) => q.expires && daysBetween(today, q.expires) <= 30).sort((a, b) => a.expires.localeCompare(b.expires));
  const drafts = reports.filter((r) => r.status === "draft").slice(0, 3);
  const finals = reports.filter((r) => r.status === "final").length;
  const due = CARDS.filter((x) => !cards[x.id] || isDue(cards[x.id])).length;
  const weak = weakest(mastery, [...COMPETENCIES], 1)[0];
  const lawCount = Object.keys(lib.entries).length;
  const lawChanged = Object.values(lib.entries).filter((e) => e.changedAt && !e.reviewed).length;
  const avgMastery = Math.round(COMPETENCIES.reduce((s, k) => s + (mastery[k]?.score ?? 0), 0) / COMPETENCIES.length);
  const toolUsage = Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("tool:")).map(([k, v]) => [k.slice(5), v]));
  const quick = rank(["reports", "law", "training", "incidents", "diagram", "quals"], toolUsage).slice(0, wide ? 6 : 4).map((id) => TOOLS.find((t) => t.id === id)!);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Stay safe tonight" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 14, paddingBottom: 40, width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center" }}>
      <Hero>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Image source={require("../../assets/icon.png")} style={{ width: 46, height: 46, borderRadius: 12 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700", letterSpacing: 1 }}>PATROLASSIST AI</Text>
            <Text style={{ color: c.text, fontSize: 24, fontWeight: "800" }} numberOfLines={1}>{greeting}{settings.officerName ? `, ${settings.officerName}` : ""}</Text>
          </View>
          <Pressable onPress={() => router.push("/settings")} accessibilityLabel="Settings" hitSlop={10}><Icon name="settings-outline" size={22} color={c.muted} /></Pressable>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Badge text={pack.label} color={c.accent} />
          {names.slice(0, 3).map((n) => <Badge key={n} text={n} color={c.gold} />)}
        </View>
        <Pressable onPress={() => router.push("/assistant")} accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.accent, borderRadius: 14, paddingHorizontal: 16, minHeight: 52, opacity: pressed ? 0.85 : 1 })}>
          <Icon name="sparkles" size={20} color="#fff" />
          <Text style={{ color: "#fff", fontSize: 16.5, fontWeight: "800", flex: 1 }}>Ask PatrolAssist</Text>
          <Icon name="mic" size={20} color="#fff" />
        </Pressable>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {[{ n: lawCount.toLocaleString(), l: "laws offline", i: "library" as const }, { n: String(finals), l: "reports done", i: "document-text" as const }, { n: `${avgMastery}%`, l: "training", i: "school" as const }].map((s) => (
            <View key={s.l} style={{ flex: 1, backgroundColor: c.card + "CC", borderRadius: 14, padding: 10, borderWidth: 1, borderColor: c.border }}>
              <Icon name={s.i} size={16} color={c.gold} />
              <Text style={{ color: c.text, fontSize: 19, fontWeight: "800", marginTop: 4 }}>{s.n}</Text>
              <Text style={{ color: c.muted, fontSize: 11.5 }}>{s.l}</Text>
            </View>
          ))}
        </View>
      </Hero>

      {(lawChanged > 0 || expiring.length > 0) && <Section>Needs your attention</Section>}
      {lawChanged > 0 && <Card icon="alert-circle" tone="warn" title={`${lawChanged} law change${lawChanged > 1 ? "s" : ""} to review`} body="Laws in your jurisdictions were updated." onPress={() => router.push("/law")} />}
      {expiring.map((q) => { const d = daysBetween(today, q.expires); return <Card key={q.id} icon="ribbon" tone={d < 0 ? "danger" : "warn"} title={q.name} badge={d < 0 ? "Expired" : `${d} days left`} onPress={() => router.push("/quals")} />; })}

      <Section>Quick tools</Section>
      <Grid>{quick.map((t) => <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} color={t.color} onPress={() => openTool(t)} />)}</Grid>

      {drafts.length > 0 && (
        <>
          <Section>Unfinished reports</Section>
          {drafts.map((r) => <Item key={r.id} icon="document-text-outline" title={incidentLabel(r.w.incidentType)} sub={`${r.w.date} · ${r.w.location || "No location yet"}`} onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })} />)}
        </>
      )}

      <Section>Training</Section>
      <Card icon="school" tone="success" title={due ? `${due} lesson card${due === 1 ? "" : "s"} ready` : "Lessons up to date"} body={weak ? `Focus area: ${weak}. Your next scenario targets it.` : undefined} onPress={() => router.push("/training")}>
        <Bar label="Overall mastery" value={avgMastery} />
      </Card>
    </ScrollView>
  );
}
