import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAgency, useSettings } from "../../src/context";
import { daysBetween } from "../../src/core/calculators";
import { INCIDENT_ICONS, incidentLabel } from "../../src/core/incidents";
import { CardState, isDue, Mastery, rank, Usage, weakest } from "../../src/core/learning";
import { emptyLibrary, LawLibrary } from "../../src/core/lawSync";
import { CARDS } from "../../src/core/lessons";
import { COMPETENCIES } from "../../src/core/scenarios";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { Report } from "../../src/reports";
import { K, useStored } from "../../src/store";
import { RADIUS, usePalette } from "../../src/theme";
import { Bar, Card, Figure, Grid, Group, GroupRow, Icon, IconName, READ_MAX, Section, Tile, useLayout, useReducedMotion, Text, tap } from "../../src/ui";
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
  const quick = rank(["reports", "incidents", "training", "diagram", "quals", "notebook", "scanner"], toolUsage).slice(0, wide ? 6 : 4).map((id) => TOOLS.find((t) => t.id === id)!);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Stay safe tonight" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const reduced = useReducedMotion();
  const stamp = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 14, gap: 14, paddingBottom: 48, width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.muted, fontSize: 14 }}>{stamp}</Text>
          <Text condensed style={{ color: c.text, fontSize: 34, fontWeight: "600", lineHeight: 38 }} numberOfLines={2}>{greeting}{settings.officerName ? `, ${settings.officerName}` : ""}</Text>
          <Text style={{ color: c.muted, fontSize: 14 }} numberOfLines={1}>{[pack.label, ...names.slice(0, 2)].join(", ")}</Text>
        </View>
        <Pressable onPress={() => router.push("/settings")} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={12} style={{ paddingTop: 6 }}><Icon name="settings-outline" size={22} color={c.muted} /></Pressable>
      </View>

      {/* The one loud element: a road-sign plate for the app's core job. */}
      <Pressable onPress={() => { tap(); router.push("/law"); }} accessibilityRole="button" accessibilityLabel="Look up a law"
        style={({ pressed }) => ({ backgroundColor: c.accent, borderRadius: RADIUS.panel, padding: 18, gap: 10, opacity: pressed ? 0.92 : 1, transform: [{ scale: pressed && !reduced ? 0.985 : 1 }] })}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text condensed style={{ color: c.onAccent, fontSize: 30, fontWeight: "700", letterSpacing: 0.3 }}>Look up a law</Text>
          <Icon name="search" size={26} color={c.onAccent} />
        </View>
        <View style={{ height: 1, backgroundColor: c.onAccent, opacity: 0.25 }} />
        <Text style={{ color: c.onAccent, fontSize: 15, lineHeight: 20 }}>
          {lawCount ? `${lawCount.toLocaleString()} sections on this phone, searchable with no signal. Try “dui”, “resisting” or a citation.` : "Loading the built-in law library…"}
        </Text>
      </Pressable>

      <Pressable onPress={() => { tap(); router.push("/assistant"); }} accessibilityRole="button" accessibilityLabel="Ask PatrolAssist"
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: RADIUS.panel, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, minHeight: 56 })}>
        <Icon name="chatbubble-ellipses-outline" size={20} color={c.text} />
        <Text style={{ color: c.text, fontSize: 16.5, fontWeight: "600", flex: 1 }}>Ask PatrolAssist</Text>
        <Icon name="mic-outline" size={20} color={c.muted} />
      </Pressable>

      {/* Numbers only once there is something to count; zeros on a new install look hollow. */}
      {finals + drafts.length + avgMastery > 0 && <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 2 }}>
        <Figure value={String(finals)} label={finals === 1 ? "report finished" : "reports finished"} />
        <Figure value={String(drafts.length)} label={drafts.length === 1 ? "draft open" : "drafts open"} />
        <Figure value={`${avgMastery}%`} label="training mastery" />
      </View>}

      {(lawChanged > 0 || expiring.length > 0) && <Section>Needs your attention</Section>}
      {lawChanged > 0 && <Card icon="alert-circle-outline" tone="warn" title={`${lawChanged} law change${lawChanged > 1 ? "s" : ""} to review`} body="Laws in your jurisdictions were updated. Read what changed before your next shift." onPress={() => router.push("/law")} />}
      {expiring.map((q) => { const d = daysBetween(today, q.expires); return <Card key={q.id} icon="ribbon-outline" tone={d < 0 ? "danger" : "warn"} title={q.name} badge={d < 0 ? "Expired" : `${d} days left`} onPress={() => router.push("/quals")} />; })}

      <Section>Your tools</Section>
      <Grid>{quick.map((t) => <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} onPress={() => openTool(t)} />)}</Grid>

      {drafts.length > 0 && (
        <>
          <Group title="Pick up where you left off">
            {drafts.map((r) => <GroupRow key={r.id} icon={(INCIDENT_ICONS[r.w.incidentType] ?? "document-text-outline") as IconName} title={incidentLabel(r.w.incidentType)} sub={`${r.w.date}, ${r.w.location || "no location yet"}`} onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })} />)}
          </Group>
        </>
      )}

      <Section>Training</Section>
      <Card icon="school-outline" title={due ? `${due} lesson card${due === 1 ? "" : "s"} ready to review` : "Lessons up to date"}
        body={avgMastery === 0 ? "Start with a five-minute scenario. Training aims at your weakest areas as you go." : weak ? `Weakest area: ${weak}. Your next scenario works on it.` : undefined} onPress={() => router.push("/training")}>
        {avgMastery > 0 ? <Bar label="Overall mastery" value={avgMastery} /> : null}
      </Card>
    </ScrollView>
  );
}
