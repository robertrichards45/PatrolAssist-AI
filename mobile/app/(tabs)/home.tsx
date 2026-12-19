import { router } from "expo-router";
import { Alert, Pressable, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAgency, useSettings } from "../../src/context";
import { daysBetween } from "../../src/core/calculators";
import { INCIDENT_ICONS, incidentLabel } from "../../src/core/incidents";
import { CardState, isDue, Mastery, rank, Usage, weakest } from "../../src/core/learning";
import { emptyLibrary, LawLibrary } from "../../src/core/lawSync";
import { CARDS } from "../../src/core/lessons";
import { missingFields } from "../../src/core/narrative";
import { COMPETENCIES } from "../../src/core/scenarios";
import { endShift, NO_SHIFT, reportsThisShift, Shift, startShift } from "../../src/core/shift";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { DutyCard, NightScene } from "../../src/premium";
import { Report } from "../../src/reports";
import { K, useStored } from "../../src/store";
import { elevation, usePalette } from "../../src/theme";
import { ActionCard, Card, Glyph, Grid, Icon, IconName, READ_MAX, Section, tap, Text, Tile, useLayout } from "../../src/ui";
import { TOOLS } from "../../src/tools";
import { useOpenTool } from "./tools";

type Qual = { id: string; name: string; expires: string };

/** How many of a report's key details are in: date, place, people, facts, disposition (and sources, when someone told you something). */
function progress(r: Report) {
  const total = 5 + (r.w.facts.some((f) => f.attribution === "reported") ? 1 : 0);
  return { done: total - missingFields(r.w).length, total };
}

/** Round glass button for the scene's top corners. */
function GlassButton({ icon, label, onPress, dot }: { icon: IconName; label: string; onPress: () => void; dot?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" })}>
      <Icon name={icon} size={20} color="#FFFFFF" />
      {dot ? <View style={{ position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: "#FFC24D", shadowColor: "#FFC24D", shadowOpacity: 0.9, shadowRadius: 5 }} /> : null}
    </Pressable>
  );
}

export default function Home() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { wide, width } = useLayout();
  const big = (useWindowDimensions().fontScale || 1) >= 1.3;
  const { profile, pack } = useAgency();
  const [settings] = useSettings();
  const [reports] = useStored<Report[]>(K.reports, []);
  const [quals] = useStored<Qual[]>(K.quals, []);
  const [cards] = useStored<Record<string, CardState>>(K.cards, {});
  const [mastery] = useStored<Mastery>(K.mastery, {});
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary());
  const [usage] = useStored<Usage>(K.usage, {});
  const [shift, setShift] = useStored<Shift>(K.shift, NO_SHIFT);
  const openTool = useOpenTool();

  const names = (profile?.jurisdictions ?? []).map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  const today = new Date().toISOString().slice(0, 10);
  const expiring = quals.filter((q) => q.expires && daysBetween(today, q.expires) <= 30).sort((a, b) => a.expires.localeCompare(b.expires));
  const drafts = reports.filter((r) => r.status === "draft").slice(0, 3);
  const [notes] = useStored<{ id: string; category: string; text: string; dueDate?: string }[]>(K.notes, []);
  const upcoming = notes.filter((n) => n.dueDate && n.dueDate >= today).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 2);
  const [lawQ, setLawQ] = useState("");
  const due = CARDS.filter((x) => !cards[x.id] || isDue(cards[x.id])).length;
  const weak = weakest(mastery, [...COMPETENCIES], 1)[0];
  const lawCount = Object.keys(lib.entries).length;
  const lawChanged = Object.values(lib.entries).filter((e) => e.changedAt && !e.reviewed).length;
  const avgMastery = Math.round(COMPETENCIES.reduce((s, k) => s + (mastery[k]?.score ?? 0), 0) / COMPETENCIES.length);
  const toolUsage = Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("tool:")).map(([k, v]) => [k.slice(5), v]));
  // The four big cards cover law, assistant and reports; the grid shows the next most-used tools.
  const more = rank(["training", "diagram", "statements", "scanner", "quals", "notebook", "calc"], toolUsage).slice(0, wide ? 6 : 4).map((id) => TOOLS.find((t) => t.id === id)!);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Stay safe tonight" : hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
  const stamp = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }).toUpperCase();
  const who = settings.officerName ? `Officer ${settings.officerName}` : [pack.label, ...names.slice(0, 1)].join(", ");
  const sceneH = 236 + insets.top * 0.5;

  const askEnd = () => Alert.alert("End your shift?", "Your shift counts reset. Reports and notes stay saved.", [
    { text: "Keep working", style: "cancel" }, { text: "End shift", style: "destructive", onPress: () => setShift(endShift()) },
  ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 120 }}>
      <NightScene height={sceneH}>
        <View style={{ position: "absolute", left: 0, right: 0, top: insets.top + 14, paddingHorizontal: 18, flexDirection: "row", alignItems: "flex-start", gap: 12, width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center" }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: "#C3CFE2", fontSize: 13, fontWeight: "600", letterSpacing: 1 }}>{stamp}</Text>
            <Text condensed style={{ color: "#FFFFFF", fontSize: 38, lineHeight: 40, fontWeight: "700", textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 18 }} numberOfLines={2} accessibilityRole="header">
              {greeting}{settings.officerName ? `,\n${who}` : ""}
            </Text>
            {!settings.officerName ? <Text style={{ color: "#C3CFE2", fontSize: 14 }} numberOfLines={1}>{who}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <GlassButton icon="notifications-outline" label={lawChanged ? `Updates, ${lawChanged} law changes` : "Updates"} dot={lawChanged > 0} onPress={() => router.push("/updates")} />
            <GlassButton icon="settings-outline" label="Settings" onPress={() => router.push("/settings")} />
          </View>
        </View>
      </NightScene>

      <View style={{ paddingHorizontal: 16, gap: 14, marginTop: -64, width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center" }}>
        <DutyCard shift={shift} callSign={settings.callSign} reports={reportsThisShift(shift, reports)} mastery={avgMastery}
          onStart={() => setShift(startShift())} onEnd={askEnd} />

        {/* Ask the law straight from Home, in the officer's own words. */}
        <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card, borderRadius: 26, paddingLeft: 16, paddingRight: 6, minHeight: 56, borderWidth: 1, borderColor: c.hues.amber.soft }, elevation(c)]}>
          <Icon name="search" size={20} color={c.accentText} />
          <TextInput value={lawQ} onChangeText={setLawQ} placeholder="Describe what happened" placeholderTextColor={c.faint} returnKeyType="search"
            accessibilityLabel="Search the law in your own words" onSubmitEditing={() => { if (lawQ.trim()) { router.push({ pathname: "/law", params: { q: lawQ.trim() } }); setLawQ(""); } }}
            style={{ flex: 1, color: c.text, fontSize: 16, paddingVertical: 12, outlineStyle: "none" } as never} />
          <Pressable onPress={() => { tap(); router.push(lawQ.trim() ? { pathname: "/law", params: { q: lawQ.trim() } } : "/law"); setLawQ(""); }} accessibilityRole="button" accessibilityLabel="Search the law"
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
            <Icon name="arrow-forward" size={20} color="#1B1405" />
          </Pressable>
        </View>

        {/* Two across normally; one per row with very large text so titles never get cut off. */}
        <View style={{ flexDirection: big ? "column" : "row", flexWrap: "wrap", gap: 12 }}>
          {([
            ["Look up a law", lawCount ? `${lawCount.toLocaleString()} sections, offline` : "Loading the law library…", "search", "amber", () => router.push("/law")],
            ["Ask PatrolAssist", "Plain answers, cited", "sparkles", "violet", () => router.push("/assistant")],
            ["Write a report", "Facts to signed PDF", "document-text", "blue", () => openTool(TOOLS.find((t) => t.id === "reports")!)],
            ["Incident guide", "What to cover, by call", "clipboard", "green", () => openTool(TOOLS.find((t) => t.id === "incidents")!)],
          ] as const).map(([title, sub, icon, hue, go]) => (
            <View key={title} style={{ width: big ? "100%" : width >= 900 ? "23%" : "48%", flexGrow: 1 }}>
              <ActionCard title={title} sub={sub} icon={icon} hue={hue} onPress={go} />
            </View>
          ))}
        </View>

        {upcoming.length > 0 && <Section>Coming up</Section>}
        {upcoming.map((n) => {
          const d = daysBetween(today, n.dueDate!);
          return (
            <Pressable key={n.id} onPress={() => { tap(); router.push("/notebook"); }} accessibilityRole="button" accessibilityLabel={`${n.category}, ${d === 0 ? "today" : `in ${d} days`}: ${n.text}`}
              style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: 22, padding: 14 }, elevation(c)]}>
              <View style={{ width: 54, alignItems: "center", borderRadius: 14, overflow: "hidden", backgroundColor: c.cardAlt }}>
                <View style={{ alignSelf: "stretch", backgroundColor: c.hues.rose.solid[1], paddingVertical: 2, alignItems: "center" }}>
                  <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "800", letterSpacing: 0.6 }}>{new Date(n.dueDate + "T12:00:00").toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</Text>
                </View>
                <Text condensed style={{ color: c.text, fontSize: 24, fontWeight: "700", paddingVertical: 2 }}>{Number(n.dueDate!.slice(8, 10))}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }} numberOfLines={1}>{n.text || n.category}</Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>{n.category} · {d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={c.faint} />
            </Pressable>
          );
        })}

        {(lawChanged > 0 || expiring.length > 0) && <Section>Needs your attention</Section>}
        {lawChanged > 0 && <Card icon="alert-circle" tone="warn" title={`${lawChanged} law change${lawChanged > 1 ? "s" : ""} to review`} body="Laws in your jurisdictions were updated. Read what changed before your next shift." onPress={() => router.push("/law")} />}
        {expiring.map((q) => { const d = daysBetween(today, q.expires); return <Card key={q.id} icon="ribbon" tone={d < 0 ? "danger" : "warn"} title={q.name} badge={d < 0 ? "Expired" : `${d} days left`} onPress={() => router.push("/quals")} />; })}

        {drafts.length > 0 && (
          <>
            <Section>Continue</Section>
            {drafts.map((r) => {
              const p = progress(r);
              return (
                <Pressable key={r.id} onPress={() => { tap(); router.push({ pathname: "/reports/[id]", params: { id: r.id } }); }} accessibilityRole="button"
                  accessibilityLabel={`${incidentLabel(r.w.incidentType)} draft, ${p.done} of ${p.total} key details`}
                  style={({ pressed }) => [{ backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: 22, padding: 16, gap: 14 }, elevation(c)]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Glyph icon={(INCIDENT_ICONS[r.w.incidentType] ?? "document-text-outline") as IconName} hue="blue" size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: c.text, fontSize: 16.5, fontWeight: "600" }} numberOfLines={1}>{incidentLabel(r.w.incidentType)}</Text>
                      <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>{[r.w.location || "No location yet", r.w.date].join(" · ")}</Text>
                    </View>
                    <Text condensed style={{ color: c.hues.blue.ink, fontSize: 21, fontWeight: "700" }}>{Math.round((p.done / p.total) * 100)}%</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.cardAlt, overflow: "hidden" }}>
                    <View style={{ width: `${Math.max(4, (p.done / p.total) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.hues.blue.solid[0] }} />
                  </View>
                </Pressable>
              );
            })}
          </>
        )}

        <Section>Training</Section>
        <Card icon="school" title={due ? `${due} lesson card${due === 1 ? "" : "s"} ready to review` : "Lessons up to date"}
          body={avgMastery === 0 ? "Start with a five-minute scenario. Training aims at your weakest areas as you go." : weak ? `Weakest area: ${weak}. Your next scenario works on it.` : undefined}
          onPress={() => router.push("/training")} />

        <Section>More tools</Section>
        <Grid>{more.map((t) => <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} hue={t.hue} onPress={() => openTool(t)} />)}</Grid>
      </View>
    </ScrollView>
  );
}
