import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useAgency } from "../src/context";
import { guideFor, INCIDENT_ICONS, incidentLabel } from "../src/core/incidents";
import { rank, recordUse, Usage } from "../src/core/learning";
import { newReport, Report } from "../src/reports";
import { K, uid, useStored } from "../src/store";
import { elevation, RADIUS, usePalette } from "../src/theme";
import { Button, Card, Chips, Field, Glyph, H, IconName, P, Screen, Text, Icon } from "../src/ui";
import { Ring, ToolHero } from "../src/premium";

type ChecklistState = Record<string, { checked: string[]; custom: string[] }>;

export default function Incidents() {
  const c = usePalette();
  const { pack } = useAgency();
  const [usage, setUsage] = useStored<Usage>(K.usage, {});
  const [state, setState] = useStored<ChecklistState>(K.checklists, {});
  const [, setReports] = useStored<Report[]>(K.reports, []);
  const [sel, setSel] = useState<string | null>(pack.incidentTypes[0] ?? null);
  const [custom, setCustom] = useState("");
  const guide = sel ? guideFor(sel) : undefined;
  const st = (sel && state[sel]) || { checked: [], custom: [] };

  // Items this officer checks most often come first (learned).
  const items = guide ? rank(guide.items.map((i) => i.id), Object.fromEntries(Object.entries(usage).filter(([k]) => k.startsWith("chk:")).map(([k, v]) => [k.slice(4), v]))).map((id) => guide.items.find((i) => i.id === id)!) : [];

  const toggle = (id: string) => {
    if (!sel) return;
    const on = st.checked.includes(id);
    setState({ ...state, [sel]: { ...st, checked: on ? st.checked.filter((x) => x !== id) : [...st.checked, id] } });
    if (!on) setUsage((u) => recordUse(u, `chk:${id}`));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="incidents" />
      <Chips scroll options={pack.incidentTypes} value={sel} onChange={setSel} labels={Object.fromEntries(pack.incidentTypes.map((t) => [t, incidentLabel(t)]))} />
      {guide && (
        <>
          {(() => {
            const total = items.length + st.custom.length, done = st.checked.length;
            return (
              <View style={[{ backgroundColor: c.card, borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 14 }, elevation(c)]}>
                <Glyph icon={((sel && INCIDENT_ICONS[sel]) || "clipboard") as IconName} hue="violet" size={48} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text condensed style={{ color: c.text, fontSize: 24, fontWeight: "700" }} numberOfLines={2} accessibilityRole="header">{guide.label}</Text>
                  <Text style={{ color: done === total && total ? c.success : c.muted, fontSize: 13.5, fontWeight: "600" }}>{done === total && total ? "Everything covered" : `${done} of ${total} covered`}</Text>
                </View>
                <Ring value={`${total ? Math.round((done / total) * 100) : 0}%`} label="" fraction={total ? done / total : 0} color={done === total && total ? "#2FD9A0" : "#A99CFF"} size={58} />
              </View>
            );
          })()}
          <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel }, elevation(c)]}><View style={{ borderRadius: RADIUS.panel, overflow: "hidden" }}>
            {[...items, ...st.custom.map((t) => ({ id: `custom:${t}`, text: `${t} (agency item)` }))].map((i, n) => {
              const on = st.checked.includes(i.id);
              return (
                <Pressable key={i.id} onPress={() => toggle(i.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 14, paddingVertical: 13, alignItems: "center", backgroundColor: pressed ? c.cardAlt : "transparent", borderTopWidth: n ? 1 : 0, borderTopColor: c.hairline })}>
                  <Icon name={on ? "checkmark-circle" : "ellipse-outline"} size={24} color={on ? c.success : c.faint} />
                  <Text style={{ color: on ? c.muted : c.text, flex: 1, fontSize: 15, lineHeight: 21 }}>{i.text}</Text>
                </Pressable>
              );
            })}
          </View></View>
          <P muted small>A guide to complete reports, not your agency's required paperwork. Items you check most move up.</P>
          {guide.reportTips.length > 0 && <Card title="Report tips" body={guide.reportTips.map((t) => "• " + t).join("\n")} />}
          <Card title="Add your agency's item">
            <Field label="Item" value={custom} onChangeText={setCustom} placeholder="e.g. Supervisor notified" />
            <Button small label="Add to this incident type" disabled={!custom.trim()} onPress={() => { setState({ ...state, [sel!]: { ...st, custom: [...st.custom, custom.trim()] } }); setCustom(""); }} />
          </Card>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Button kind="ghost" label="Clear checks" onPress={() => setState({ ...state, [sel!]: { ...st, checked: [] } })} /></View>
            <View style={{ flex: 1 }}><Button label="Start report" onPress={() => { const r = newReport(uid(), sel!); setReports((p) => [r, ...p]); router.push({ pathname: "/reports/[id]", params: { id: r.id } }); }} /></View>
          </View>
        </>
      )}
    </Screen>
  );
}
