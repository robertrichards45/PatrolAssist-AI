import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Ring, ToolHero } from "../src/premium";
import { elevation, usePalette } from "../src/theme";
import { addDays, daysBetween } from "../src/core/calculators";
import { cancel, remindOn } from "../src/notify";
import { K, uid, useStored } from "../src/store";
import { Button, Chips, Empty, Field, H, P, Screen, Text } from "../src/ui";

type Qual = { id: string; name: string; authority: string; completed: string; expires: string; renewal: string; reminderIds: string[]; history: string[] };
const PRESETS = ["CPR", "First aid", "Firearms qualification", "Driver training", "State certification", "Continuing education", "Instructor certification", "Annual training", "Custom"] as const;
const OFFSETS = [90, 60, 30, 14, 7];

export default function Quals() {
  const c = usePalette();
  const [quals, setQuals] = useStored<Qual[]>(K.quals, []);
  const [preset, setPreset] = useState<(typeof PRESETS)[number] | null>(null);
  const [d, setD] = useState({ name: "", authority: "", completed: "", expires: "", renewal: "" });
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...quals].sort((a, b) => (a.expires || "9999").localeCompare(b.expires || "9999"));

  async function schedule(q: Qual): Promise<string[]> {
    if (!q.expires) return [];
    const ids: string[] = [];
    for (const off of OFFSETS) {
      const id = await remindOn(addDays(q.expires, -off), `${q.name} expires in ${off} days`, `Expires ${q.expires}.${q.renewal ? ` Renewal: ${q.renewal}` : ""}`);
      if (id) ids.push(id);
    }
    return ids;
  }

  async function add() {
    const q: Qual = { id: uid(), ...d, name: d.name || preset || "", reminderIds: [], history: d.completed ? [d.completed] : [] };
    q.reminderIds = await schedule(q);
    setQuals([...quals, q]);
    setD({ name: "", authority: "", completed: "", expires: "", renewal: "" }); setPreset(null);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="quals" />
      {sorted.length === 0 ? <Empty icon="ribbon-outline" title="No qualifications yet" text="Add a certification below and you’ll get reminders 90, 60, 30, 14 and 7 days before it expires." /> : sorted.map((q) => {
        const left = q.expires ? daysBetween(today, q.expires) : null;
        return (
          <View key={q.id} style={[{ backgroundColor: c.card, borderRadius: 22, padding: 16, gap: 14 }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              {/* How much of the certification's life is left, from completion to expiration. */}
              <Ring size={62} value={left === null ? "∞" : left < 0 ? "!" : String(left)} label=""
                fraction={left === null ? 1 : q.completed ? left / Math.max(1, daysBetween(q.completed, q.expires)) : left > 90 ? 1 : left / 90}
                color={left === null || left > 90 ? "#2FD9A0" : left > 30 ? "#FFC24D" : "#FB7185"} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }} numberOfLines={2}>{q.name}</Text>
                <Text style={{ color: left !== null && left <= 30 ? (left < 0 ? c.danger : c.accentText) : c.muted, fontSize: 14, fontWeight: "600" }}>
                  {left === null ? "No expiration" : left < 0 ? `Expired ${-left} day${left === -1 ? "" : "s"} ago` : left === 0 ? "Expires today" : `${left} day${left === 1 ? "" : "s"} left · ${q.expires}`}
                </Text>
                {q.authority ? <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>{q.authority}</Text> : null}
              </View>
            </View>
            {q.renewal || q.history.length > 1 ? (
              <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>{[q.renewal ? `Renewal: ${q.renewal}` : "", q.history.length > 1 ? `Completed ${q.history.join(", ")}` : ""].filter(Boolean).join("\n")}</Text>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button small icon="refresh" label="Renewed today" onPress={async () => {
                const exp = q.expires && q.completed ? addDays(today, daysBetween(q.completed, q.expires)) : q.expires;
                await cancel(q.reminderIds);
                const nq = { ...q, completed: today, expires: exp, history: [...q.history, today] };
                nq.reminderIds = await schedule(nq);
                setQuals(quals.map((x) => (x.id === q.id ? nq : x)));
                Alert.alert("Updated", exp ? `New expiration: ${exp}` : "Completion recorded.");
              }} /></View>
              <Button small kind="ghost" icon="trash-outline" label="Delete" onPress={() => Alert.alert(`Delete ${q.name}?`, "Its reminders are cancelled too.", [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: async () => { await cancel(q.reminderIds); setQuals(quals.filter((x) => x.id !== q.id)); } },
              ])} />
            </View>
          </View>
        );
      })}
      <H>Add qualification</H>
      <Chips scroll options={PRESETS} value={preset} onChange={(p) => { setPreset(p); if (p !== "Custom") setD({ ...d, name: p }); }} />
      <Field label="Name" value={d.name} onChangeText={(v) => setD({ ...d, name: v })} />
      <Field label="Issuing authority" value={d.authority} onChangeText={(v) => setD({ ...d, authority: v })} placeholder="e.g. State POST, American Heart Association" />
      <Field label="Completed" value={d.completed} onChangeText={(v) => setD({ ...d, completed: v })} placeholder="YYYY-MM-DD" />
      <Field label="Expires" value={d.expires} onChangeText={(v) => setD({ ...d, expires: v })} placeholder="YYYY-MM-DD" />
      <Field label="Renewal requirements (optional)" value={d.renewal} onChangeText={(v) => setD({ ...d, renewal: v })} multiline />
      <Button label="Save" disabled={!(d.name || preset)} onPress={add} />
      <P muted small>Reminders come 90, 60, 30, 14 and 7 days before a date. Renewal rules come from your certifying authority.</P>
    </Screen>
  );
}
