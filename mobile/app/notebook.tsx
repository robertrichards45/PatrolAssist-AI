import { Stack } from "expo-router";
import { useState } from "react";
import { cancel, remindOn } from "../src/notify";
import { K, uid, useStored } from "../src/store";
import { Button, Card, Chips, Empty, Field, H, Item, P, Screen } from "../src/ui";

type Note = { id: string; at: string; category: string; text: string; favorite: boolean; dueDate?: string; reminderId?: string | null };
const CATS = ["Shift note", "Court date", "Training date", "Appointment", "Follow-up", "Personal"] as const;

export default function Notebook() {
  const [notes, setNotes] = useStored<Note[]>(K.notes, []);
  const [cat, setCat] = useState<(typeof CATS)[number]>("Shift note");
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"All" | "Upcoming" | "Favorites">("All");
  const today = new Date().toISOString().slice(0, 10);
  const list = notes
    .filter((n) => (filter === "Favorites" ? n.favorite : filter === "Upcoming" ? n.dueDate && n.dueDate >= today : true))
    .filter((n) => !q || `${n.text} ${n.category}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (filter === "Upcoming" ? (a.dueDate ?? "").localeCompare(b.dueDate ?? "") : b.at.localeCompare(a.at)));

  async function add() {
    const dated = cat !== "Shift note" && cat !== "Personal" && /^\d{4}-\d{2}-\d{2}$/.test(due);
    const reminderId = dated ? await remindOn(due, cat, text.slice(0, 120)) : null;
    setNotes([{ id: uid(), at: new Date().toISOString(), category: cat, text: text.trim(), favorite: false, dueDate: dated ? due : undefined, reminderId }, ...notes]);
    setText(""); setDue("");
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Shift notebook" }} />
      <P muted small>Personal notes and dates, timestamped automatically. Follow your agency's rules on personal notes, since they may be discoverable in court.</P>
      <Chips options={CATS} value={cat} onChange={setCat} />
      <Field label="Note" value={text} onChangeText={setText} multiline />
      {cat !== "Shift note" && cat !== "Personal" && <Field label="Date (reminder at 9:00 AM)" value={due} onChangeText={setDue} placeholder="YYYY-MM-DD" />}
      <Button label="Save note" disabled={!text.trim()} onPress={add} />
      <H>Notes</H>
      <Field label="Search" value={q} onChangeText={setQ} />
      <Chips options={["All", "Upcoming", "Favorites"] as const} value={filter} onChange={setFilter} />
      {list.length === 0 ? <Empty icon="book-outline" title="No notes here" text="Write a note above. Court dates and follow-ups with a date show under Upcoming." /> : list.map((n) => (
        <Card key={n.id} title={`${n.category}${n.dueDate ? `, due ${n.dueDate}` : ""}${n.favorite ? " (starred)" : ""}`} body={`${n.text}\n${new Date(n.at).toLocaleString()}`}>
          <Item title={n.favorite ? "Remove favorite" : "Favorite"} onPress={() => setNotes(notes.map((x) => (x.id === n.id ? { ...x, favorite: !x.favorite } : x)))} />
          <Item title="Delete" onPress={async () => { if (n.reminderId) await cancel([n.reminderId]); setNotes(notes.filter((x) => x.id !== n.id)); }} />
        </Card>
      ))}
    </Screen>
  );
}
