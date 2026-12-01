import { Stack } from "expo-router";
import { useState } from "react";
import { cancel, remindOn } from "../src/notify";
import { K, uid, useStored } from "../src/store";
import { Alert, Pressable, View } from "react-native";
import { elevation, HueKey, usePalette } from "../src/theme";
import { Button, Chips, Empty, Field, Glyph, H, Icon, IconName, P, Screen, Segmented, tap, Text } from "../src/ui";
import { InkView, SignaturePad } from "../src/SignaturePad";

type Note = { id: string; at: string; category: string; text: string; favorite: boolean; dueDate?: string; reminderId?: string | null; /** Handwriting (core/ink format), when written with Apple Pencil or a finger. */ ink?: string };
const CATS = ["Shift note", "Court date", "Training date", "Appointment", "Follow-up", "Personal"] as const;
type Cat = (typeof CATS)[number];
const CAT_LOOK: Record<Cat, [IconName, HueKey]> = {
  "Shift note": ["document-text", "blue"], "Court date": ["hammer", "amber"], "Training date": ["school", "green"],
  Appointment: ["calendar", "cyan"], "Follow-up": ["return-up-forward", "violet"], Personal: ["person", "rose"],
};

export default function Notebook() {
  const c = usePalette();
  const [notes, setNotes] = useStored<Note[]>(K.notes, []);
  const [cat, setCat] = useState<(typeof CATS)[number]>("Shift note");
  const [text, setText] = useState("");
  const [how, setHow] = useState<"Type" | "Handwrite">("Type");
  const [ink, setInk] = useState("");
  const [padKey, setPadKey] = useState(0);
  const [due, setDue] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"All" | "Upcoming" | "Favorites">("All");
  const today = new Date().toISOString().slice(0, 10);
  const list = notes
    .filter((n) => (filter === "Favorites" ? n.favorite : filter === "Upcoming" ? n.dueDate && n.dueDate >= today : true))
    .filter((n) => !q || `${n.text} ${n.category} ${n.ink ? "handwritten" : ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (filter === "Upcoming" ? (a.dueDate ?? "").localeCompare(b.dueDate ?? "") : b.at.localeCompare(a.at)));

  async function add() {
    const dated = cat !== "Shift note" && cat !== "Personal" && /^\d{4}-\d{2}-\d{2}$/.test(due);
    const handwritten = how === "Handwrite" && !!ink;
    const reminderId = dated ? await remindOn(due, cat, text.trim() ? text.slice(0, 120) : handwritten ? "Handwritten note" : cat) : null;
    setNotes([{ id: uid(), at: new Date().toISOString(), category: cat, text: text.trim(), favorite: false, dueDate: dated ? due : undefined, reminderId, ink: handwritten ? ink : undefined }, ...notes]);
    setText(""); setDue(""); setInk(""); setPadKey((k) => k + 1);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Shift notebook" }} />
      <Chips scroll options={CATS} value={cat} onChange={setCat} />
      <Segmented options={["Type", "Handwrite"] as const} value={how} onChange={setHow} />
      {how === "Type" ? <Field label="Note" value={text} onChangeText={setText} multiline /> : (
        <>
          <SignaturePad key={padKey} page value={ink} onChange={setInk} label="Handwriting page" />
          <Field label="Title (optional, makes it searchable)" value={text} onChangeText={setText} placeholder="e.g. Plate from the Elm St stop" />
        </>
      )}
      {cat !== "Shift note" && cat !== "Personal" && <Field label="Date (reminder at 9:00 AM)" value={due} onChangeText={setDue} placeholder="YYYY-MM-DD" />}
      <Button label="Save note" disabled={how === "Type" ? !text.trim() : !ink} onPress={add} />
      <H>Notes</H>
      <Field label="Search" value={q} onChangeText={setQ} />
      <Chips scroll options={["All", "Upcoming", "Favorites"] as const} value={filter} onChange={setFilter} />
      {list.length === 0 ? <Empty icon="book-outline" title="No notes here" text="Write a note above. Court dates and follow-ups with a date show under Upcoming." /> : list.map((n) => (
        <View key={n.id} style={[{ backgroundColor: c.card, borderRadius: 20, padding: 16, gap: 10, borderLeftWidth: 4, borderLeftColor: c.hues[CAT_LOOK[n.category as Cat]?.[1] ?? "slate"].solid[0] }, elevation(c)]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Glyph icon={CAT_LOOK[n.category as Cat]?.[0] ?? "document-text"} hue={CAT_LOOK[n.category as Cat]?.[1] ?? "slate"} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: c.text, fontSize: 15.5, fontWeight: "700" }}>{n.category}</Text>
              <Text style={{ color: n.dueDate && n.dueDate >= today ? c.hues[CAT_LOOK[n.category as Cat]?.[1] ?? "slate"].ink : c.muted, fontSize: 13, fontWeight: n.dueDate ? "600" : "400" }}>
                {n.dueDate ? `Due ${n.dueDate}` : new Date(n.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </Text>
            </View>
            <Pressable onPress={() => { tap(); setNotes(notes.map((x) => (x.id === n.id ? { ...x, favorite: !x.favorite } : x))); }} hitSlop={10}
              accessibilityRole="button" accessibilityLabel={n.favorite ? "Remove star" : "Star this note"} accessibilityState={{ selected: n.favorite }}>
              <Icon name={n.favorite ? "star" : "star-outline"} size={22} color={n.favorite ? "#FFC24D" : c.faint} />
            </Pressable>
            <Pressable onPress={() => Alert.alert("Delete this note?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: async () => { if (n.reminderId) await cancel([n.reminderId]); setNotes(notes.filter((x) => x.id !== n.id)); } }])}
              hitSlop={10} accessibilityRole="button" accessibilityLabel="Delete note">
              <Icon name="trash-outline" size={20} color={c.faint} />
            </Pressable>
          </View>
          {n.text ? <Text selectable style={{ color: c.text, fontSize: n.ink ? 15 : 16, lineHeight: 23, fontWeight: n.ink ? "600" : "400" }}>{n.text}</Text> : null}
          {n.ink ? <InkView value={n.ink} /> : null}
        </View>
      ))}
      <P muted small>Notes are timestamped and stay on this phone. Personal notes may be discoverable in court; follow your agency's rules.</P>
    </Screen>
  );
}
