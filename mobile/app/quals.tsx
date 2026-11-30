import { Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { addDays, daysBetween } from "../src/core/calculators";
import { cancel, remindOn } from "../src/notify";
import { K, uid, useStored } from "../src/store";
import { Button, Card, Chips, Empty, Field, H, P, Screen } from "../src/ui";

type Qual = { id: string; name: string; authority: string; completed: string; expires: string; renewal: string; reminderIds: string[]; history: string[] };
const PRESETS = ["CPR", "First aid", "Firearms qualification", "Driver training", "State certification", "Continuing education", "Instructor certification", "Annual training", "Custom"] as const;
const OFFSETS = [90, 60, 30, 14, 7];

export default function Quals() {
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
      <Stack.Screen options={{ title: "Qualifications" }} />
      <P muted small>Personal reminders at 90, 60, 30, 14 and 7 days before expiration. Official renewal requirements come from your certifying authority — they differ by state and agency.</P>
      {sorted.length === 0 ? <Empty icon="ribbon-outline" title="No qualifications yet" text="Add a certification below and you’ll get reminders 90, 60, 30, 14 and 7 days before it expires." /> : sorted.map((q) => {
        const left = q.expires ? daysBetween(today, q.expires) : null;
        return (
          <Card key={q.id} title={q.name} tone={left !== null && left <= 30 ? "warn" : undefined}
            badge={left === null ? "No expiration" : left < 0 ? `Expired ${-left} days ago` : `${left} days left`}
            body={`${q.authority ? q.authority + "\n" : ""}Completed: ${q.completed || "—"} · Expires: ${q.expires || "—"}${q.renewal ? `\nRenewal: ${q.renewal}` : ""}${q.history.length > 1 ? `\nHistory: ${q.history.join(", ")}` : ""}`}>
            <Button small kind="ghost" label="Renewed today" onPress={async () => {
              const exp = q.expires && q.completed ? addDays(today, daysBetween(q.completed, q.expires)) : q.expires;
              await cancel(q.reminderIds);
              const nq = { ...q, completed: today, expires: exp, history: [...q.history, today] };
              nq.reminderIds = await schedule(nq);
              setQuals(quals.map((x) => (x.id === q.id ? nq : x)));
              Alert.alert("Updated", exp ? `New expiration: ${exp}` : "Completion recorded.");
            }} />
            <Button small kind="ghost" label="Delete" onPress={async () => { await cancel(q.reminderIds); setQuals(quals.filter((x) => x.id !== q.id)); }} />
          </Card>
        );
      })}
      <H>Add qualification</H>
      <Chips options={PRESETS} value={preset} onChange={(p) => { setPreset(p); if (p !== "Custom") setD({ ...d, name: p }); }} />
      <Field label="Name" value={d.name} onChangeText={(v) => setD({ ...d, name: v })} />
      <Field label="Issuing authority" value={d.authority} onChangeText={(v) => setD({ ...d, authority: v })} placeholder="e.g. State POST, American Heart Association" />
      <Field label="Completed" value={d.completed} onChangeText={(v) => setD({ ...d, completed: v })} placeholder="YYYY-MM-DD" />
      <Field label="Expires" value={d.expires} onChangeText={(v) => setD({ ...d, expires: v })} placeholder="YYYY-MM-DD" />
      <Field label="Renewal requirements (optional)" value={d.renewal} onChangeText={(v) => setD({ ...d, renewal: v })} multiline />
      <Button label="Save" disabled={!(d.name || preset)} onPress={add} />
    </Screen>
  );
}
