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
import { LinearGradient } from "expo-linear-gradient";
import { DutyCard } from "../../src/premium";
import { Report } from "../../src/reports";
import { K, useStored } from "../../src/store";
import { elevation, RADIUS, usePalette } from "../../src/theme";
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
  const [lawHistory] = useStored<string[]>("law_history", []);
  const [refs] = useStored<{ id: string }[]>(K.userRefs, []);
  const [usage] = useStored<Usage>(K.usage, {});
  const [shift, setShift] = useStored<Shift>(K.shift, NO_SHIFT);
  const openTool = useOpenTool();

  const names = (profile?.jurisdictions ?? []).map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  const primaryJuris = names[0] ?? "Select jurisdiction";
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
  const selectedIds = (settings.homeTools?.length ? settings.homeTools : ["law", "assistant", "reports", "scanner", "incidents", "notebook"]);
  const quickTools = selectedIds.map((id) => TOOLS.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const who = settings.officerName ? `${settings.officerName}` : pack.label;

  const askEnd = () => Alert.alert("End your shift?", "Your shift counts reset. Reports and notes stay saved.", [
    { text: "Keep working", style: "cancel" }, { text: "End shift", style: "destructive", onPress: () => setShift(endShift()) },
  ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Authoritative Enterprise Header with Depth */}
      <LinearGradient colors={c.scheme === "dark" ? ["#162642", "#0D1628"] : ["#14233C", "#0F1B30"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderBottomWidth: 2, borderBottomColor: c.accent, paddingTop: insets.top + 10, paddingBottom: 16, paddingHorizontal: 16 }}>
        <View style={{ width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center", gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text condensed style={{ color: "#F1F5F9", fontSize: 26, fontWeight: "700", letterSpacing: 0.4 }} accessibilityRole="header">PatrolAssist</Text>
              <Text style={{ color: "#94A3B8", fontSize: 13 }} numberOfLines={1}>{who}</Text>
            </View>
            <Pressable onPress={() => { tap(); router.push("/onboarding"); }} accessibilityRole="button" accessibilityLabel={`Current jurisdiction ${primaryJuris}. Tap to change`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.09)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", borderRadius: RADIUS.control, paddingHorizontal: 10, paddingVertical: 6, maxWidth: 165 })}>
              <Icon name="location-outline" size={14} color="#60A5FA" />
              <Text style={{ color: "#F1F5F9", fontSize: 12.5, fontWeight: "600" }} numberOfLines={1}>{primaryJuris}</Text>
            </Pressable>
            <Pressable onPress={() => { tap(); router.push("/updates"); }} accessibilityRole="button" accessibilityLabel={lawChanged ? `Updates, ${lawChanged} law changes` : "Updates"} hitSlop={8}
              style={({ pressed }) => ({ width: 38, height: 38, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.09)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" })}>
              <Icon name="notifications-outline" size={18} color="#F1F5F9" />
              {lawChanged > 0 ? <View style={{ position: "absolute", top: 7, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: c.warn }} /> : null}
            </Pressable>
            <Pressable onPress={() => { tap(); router.push("/settings"); }} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8}
              style={({ pressed }) => ({ width: 38, height: 38, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.09)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" })}>
              <Icon name="settings-outline" size={18} color="#F1F5F9" />
            </Pressable>
          </View>

          {/* Primary Universal Law Search + Instant Voice Scene Input */}
          <View style={[{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.card, borderRadius: RADIUS.panel, paddingLeft: 14, paddingRight: 6, minHeight: 50, borderWidth: 1, borderColor: c.scheme === "dark" ? "#2E4362" : c.border }, elevation(c)]}>
            <Icon name="search" size={18} color={c.accentText} />
            <TextInput value={lawQ} onChangeText={setLawQ} placeholder="Search statutes, offenses, or describe a scene…" placeholderTextColor={c.faint} returnKeyType="search"
              accessibilityLabel="Search the law" onSubmitEditing={() => { if (lawQ.trim()) { router.push({ pathname: "/laws", params: { q: lawQ.trim() } }); setLawQ(""); } }}
              style={{ flex: 1, color: c.text, fontSize: 15.5, paddingVertical: 10, outlineStyle: "none" } as never} />
            <Pressable onPress={() => { tap(); router.push({ pathname: "/assistant", params: { voice: "1" } }); }} accessibilityRole="button" accessibilityLabel="Talk to PatrolAssist"
              style={({ pressed }) => ({ width: 38, height: 38, borderRadius: RADIUS.control, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accent, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
              <Icon name="mic" size={18} color={c.accentText} />
            </Pressable>
            <Pressable onPress={() => { tap(); router.push(lawQ.trim() ? { pathname: "/laws", params: { q: lawQ.trim() } } : "/laws"); setLawQ(""); }} accessibilityRole="button" accessibilityLabel="Search the law"
              style={({ pressed }) => ({ width: 38, height: 38, borderRadius: RADIUS.control, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <Icon name="arrow-forward" size={18} color={c.onAccent} />
            </Pressable>
          </View>

          {lawHistory.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {lawHistory.slice(0, 5).map((h) => (
                <Pressable key={h} onPress={() => { tap(); router.push({ pathname: "/laws", params: { q: h } }); }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", borderRadius: RADIUS.plate, paddingHorizontal: 10, paddingVertical: 5 })}>
                  <Icon name="time-outline" size={13} color="#94A3B8" />
                  <Text style={{ color: "#E2E8F0", fontSize: 12.5 }}>{h}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14, width: "100%", maxWidth: wide ? 1100 : READ_MAX, alignSelf: "center" }}>
        <DutyCard shift={shift} callSign={settings.callSign} reports={reportsThisShift(shift, reports)} mastery={avgMastery}
          onStart={() => setShift(startShift())} onEnd={askEnd} />

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Section>Quick access</Section>
          <Pressable onPress={() => { tap(); router.push("/settings"); }} hitSlop={8}>
            <Text style={{ color: c.accentText, fontSize: 13, fontWeight: "600" }}>Customize</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: big ? "column" : "row", flexWrap: "wrap", gap: 10 }}>
          <View style={{ width: big ? "100%" : width >= 900 ? "23%" : "48%", flexGrow: 1 }}>
            <ActionCard title="Law Lookup" sub={lawCount ? `${lawCount.toLocaleString()} sections offline` : "Loading library…"} icon="book-outline" hue="blue" onPress={() => router.push("/laws")} />
          </View>
          <View style={{ width: big ? "100%" : width >= 900 ? "23%" : "48%", flexGrow: 1 }}>
            <ActionCard title="AI Assistant" sub="Source-grounded reference" icon="sparkles-outline" hue="violet" onPress={() => router.push("/assistant")} />
          </View>
          <View style={{ width: big ? "100%" : width >= 900 ? "23%" : "48%", flexGrow: 1 }}>
            <ActionCard title="Report Writer" sub={`${drafts.length} active draft${drafts.length === 1 ? "" : "s"}`} icon="document-text-outline" hue="cyan" onPress={() => openTool(TOOLS.find((t) => t.id === "reports")!)} />
          </View>
          <View style={{ width: big ? "100%" : width >= 900 ? "23%" : "48%", flexGrow: 1 }}>
            <ActionCard title="Saved References" sub={`${refs.length} personal bookmark${refs.length === 1 ? "" : "s"}`} icon="bookmark-outline" hue="amber" onPress={() => router.push("/laws")} />
          </View>
        </View>

        <Grid>{quickTools.filter((t) => !["law", "assistant", "reports"].includes(t.id)).map((t) => <Tile key={t.id} title={t.title} sub={t.sub} icon={t.icon} hue={t.hue} onPress={() => openTool(t)} />)}</Grid>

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
      </View>
    </ScrollView>
  );
}
