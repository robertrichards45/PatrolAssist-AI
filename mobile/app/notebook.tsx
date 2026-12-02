import { Stack } from "expo-router";
import { ReactNode, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Alert, PixelRatio, Pressable, ScrollView, TextInput, View } from "react-native";
import { cancel, remindOn } from "../src/notify";
import { K, uid, useStored } from "../src/store";
import { HueKey, PAPER, usePalette } from "../src/theme";
import { Button, Chips, Empty, H, Icon, IconName, P, Screen, tap, Text } from "../src/ui";
import { InkView, SignaturePad } from "../src/SignaturePad";

type Note = { id: string; at: string; category: string; text: string; favorite: boolean; dueDate?: string; reminderId?: string | null; /** Handwriting (core/ink format), when written with Apple Pencil or a finger. */ ink?: string };
const CATS = ["Shift note", "Court date", "Training date", "Appointment", "Follow-up", "Personal"] as const;
type Cat = (typeof CATS)[number];
const CAT_LOOK: Record<Cat, [IconName, HueKey]> = {
  "Shift note": ["document-text", "blue"], "Court date": ["hammer", "amber"], "Training date": ["school", "green"],
  Appointment: ["calendar", "cyan"], "Follow-up": ["return-up-forward", "violet"], Personal: ["person", "rose"],
};
// Category tabs on the edge of the page, like colored sticky flags.
const TAB: Record<Cat, string> = { "Shift note": "#7FB2E5", "Court date": "#F2B44B", "Training date": "#7BCB8C", Appointment: "#6CCFD6", "Follow-up": "#B59BEA", Personal: "#EE9AAE" };

const HAND = "Kalam_400Regular", HAND_BOLD = "Kalam_700Bold";
const MARGIN = 46; // left of the red margin line, where dates are written

/** Line spacing follows the phone's text size so handwriting-style text always sits on the rules. */
function useRule() {
  const scale = Math.min(PixelRatio.getFontScale(), 1.6);
  const size = Math.round(18 * scale);
  return { size, line: Math.round(size * 1.62) };
}

/** Blue rules and the red double margin behind any content. `top` is where the first line's box starts. */
function Rules({ height, line, top }: { height: number; line: number; top: number }) {
  const n = Math.max(0, Math.floor((height - top) / line));
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: top + (i + 1) * line - 5, height: 1, backgroundColor: PAPER.rule }} />
      ))}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: MARGIN - 6, width: 1, backgroundColor: PAPER.margin }} />
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: MARGIN - 3, width: 1, backgroundColor: PAPER.margin, opacity: 0.55 }} />
    </>
  );
}

/** A sheet of yellow ruled paper. `bound` adds the spiral binding across the top (the open pad); otherwise a torn-off page. */
function Sheet({ children, bound, flag }: { children: ReactNode; bound?: boolean; flag?: string }) {
  const { line } = useRule();
  const [h, setH] = useState(0);
  const top = bound ? 28 : 14;
  return (
    <View style={{ marginTop: bound ? 10 : 0 }}>
      {/* Pages underneath, peeking out at the bottom of the open pad. */}
      {bound ? <>
        <View style={{ position: "absolute", left: 6, right: 6, bottom: -8, height: 20, borderRadius: 6, backgroundColor: PAPER.sheetEdge }} />
        <View style={{ position: "absolute", left: 3, right: 3, bottom: -4, height: 20, borderRadius: 6, backgroundColor: "#F6EBB3" }} />
      </> : null}
      <View onLayout={(e) => setH(e.nativeEvent.layout.height)}
        style={{ backgroundColor: PAPER.sheet, borderRadius: bound ? 6 : 3, paddingTop: top, paddingBottom: line * 0.6, paddingLeft: MARGIN + 6, paddingRight: 16, overflow: "hidden",
          shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
        <Rules height={h} line={line} top={top} />
        {!bound ? ( // perforated tear line along the top
          <View pointerEvents="none" style={{ position: "absolute", top: 4, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 }}>
            {Array.from({ length: 40 }, (_, i) => <View key={i} style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: PAPER.sheetEdge }} />)}
          </View>
        ) : null}
        {flag ? <View pointerEvents="none" style={{ position: "absolute", top: bound ? 18 : 0, right: 18, width: 16, height: 26, backgroundColor: flag, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, opacity: 0.9 }} /> : null}
        {children}
      </View>
      {bound ? <Binding /> : null}
    </View>
  );
}

/** Spiral wire across the top of the pad. */
function Binding() {
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: -10, left: 0, right: 0, height: 30 }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 14, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: PAPER.binding }} />
      <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingHorizontal: 10 }}>
        {Array.from({ length: 16 }, (_, i) => (
          <View key={i} style={{ alignItems: "center" }}>
            <View style={{ width: 7, height: 24, borderRadius: 4, backgroundColor: PAPER.coil, borderWidth: 1, borderColor: "#8C929C" }} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#3A3E46", marginTop: -6 }} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Small handwritten-style text written in the margin or the header line. */
function Margin({ children, color = PAPER.pencil, top }: { children: ReactNode; color?: string; top: number }) {
  return <Text numberOfLines={2} style={{ position: "absolute", left: 4, top, width: MARGIN - 12, color, fontFamily: HAND, fontSize: 11, lineHeight: 13, textAlign: "center" }}>{children}</Text>;
}

const stamp = (iso: string) => {
  const d = new Date(iso);
  return { date: `${d.getMonth() + 1}/${d.getDate()}`, time: `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}` };
};


/** Colored index tabs along the top of the pad, one per kind of note. */
function IndexTabs({ value, onChange }: { value: Cat; onChange: (c: Cat) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingHorizontal: 6, alignItems: "flex-end" }}>
      {CATS.map((k) => {
        const on = k === value;
        return (
          <Pressable key={k} onPress={() => { tap(); onChange(k); }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={k}
            style={{ backgroundColor: TAB[k], borderTopLeftRadius: 10, borderTopRightRadius: 10, paddingHorizontal: 12, paddingTop: on ? 10 : 7, paddingBottom: on ? 10 : 7,
              flexDirection: "row", alignItems: "center", gap: 6, opacity: on ? 1 : 0.72, minHeight: 44 }}>
            <Icon name={CAT_LOOK[k][0]} size={14} color="#1B2238" />
            <Text style={{ color: "#1B2238", fontFamily: on ? HAND_BOLD : HAND, fontSize: 15 }}>{k}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Keyboard or pen, chosen with two round buttons on the cover. */
function ModeSwitch({ value, onChange }: { value: "Type" | "Handwrite"; onChange: (v: "Type" | "Handwrite") => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup">
      {([["Type", "text-outline"], ["Handwrite", "pencil"]] as const).map(([m, icon]) => {
        const on = value === m;
        return (
          <Pressable key={m} onPress={() => { tap(); onChange(m); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={m}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 22,
              backgroundColor: on ? PAPER.sheet : "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: on ? PAPER.sheet : "rgba(233,210,170,0.35)" }}>
            <Icon name={icon} size={16} color={on ? "#1B2238" : "#E9D2AA"} />
            <Text style={{ color: on ? "#1B2238" : "#E9D2AA", fontFamily: HAND_BOLD, fontSize: 15 }}>{m}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Today", "Yesterday" or "Mon, Nov 30" for grouping pages by day. */
function dayLabel(iso: string) {
  const d = new Date(iso), t = new Date();
  const key = (x: Date) => x.toDateString();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (key(d) === key(t)) return "Today";
  if (key(d) === key(y)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", ...(d.getFullYear() !== t.getFullYear() ? { year: "numeric" } : {}) });
}

export default function Notebook() {
  const c = usePalette();
  const { size, line } = useRule();
  const [notes, setNotes] = useStored<Note[]>(K.notes, []);
  const [cat, setCat] = useState<Cat>("Shift note");
  const [text, setText] = useState("");
  const [how, setHow] = useState<"Type" | "Handwrite">("Type");
  const [ink, setInk] = useState("");
  const [padKey, setPadKey] = useState(0);
  const [due, setDue] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"All" | "Upcoming" | "Favorites">("All");
  const [shown, setShown] = useState(40); // pages drawn at once; a year of notes stays quick
  const today = new Date().toISOString().slice(0, 10);
  const now = stamp(new Date().toISOString());
  const dated = cat !== "Shift note" && cat !== "Personal";
  const upcoming = notes.filter((n) => n.dueDate && n.dueDate >= today).length;
  const list = notes
    .filter((n) => (filter === "Favorites" ? n.favorite : filter === "Upcoming" ? n.dueDate && n.dueDate >= today : true))
    .filter((n) => !q || `${n.text} ${n.category} ${n.ink ? "handwritten" : ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (filter === "Upcoming" ? (a.dueDate ?? "").localeCompare(b.dueDate ?? "") : b.at.localeCompare(a.at)));

  const [saving, setSaving] = useState(false);
  async function add() {
    if (saving) return; // a double tap must not save the page twice
    setSaving(true);
    try {
    const isDated = dated && /^\d{4}-\d{2}-\d{2}$/.test(due);
    const handwritten = how === "Handwrite" && !!ink;
    const reminderId = isDated ? await remindOn(due, cat, text.trim() ? text.slice(0, 120) : handwritten ? "Handwritten note" : cat) : null;
    setNotes([{ id: uid(), at: new Date().toISOString(), category: cat, text: text.trim(), favorite: false, dueDate: isDated ? due : undefined, reminderId, ink: handwritten ? ink : undefined }, ...notes]);
    setText(""); setDue(""); setInk(""); setPadKey((k) => k + 1);
    } finally { setSaving(false); }
  }

  const handText = { color: PAPER.ink, fontFamily: HAND, fontSize: size, lineHeight: line } as const;

  return (
    <Screen>
      <Stack.Screen options={{ title: "Shift notebook" }} />
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ color: c.text, fontFamily: HAND_BOLD, fontSize: 24 }}>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</Text>
        <Text style={{ color: c.muted, fontSize: 13 }}>{upcoming ? `${upcoming} upcoming` : `${notes.length} page${notes.length === 1 ? "" : "s"}`}</Text>
      </View>

      {/* The leather cover with the pad clipped inside it. */}
      <LinearGradient colors={["#4B3527", "#2E2018"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 6 }}>
        <View style={{ borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(214,178,132,0.55)", paddingTop: 12, paddingBottom: 14, paddingHorizontal: 8, gap: 12 }}>
          <IndexTabs value={cat} onChange={setCat} />
          <Sheet bound>
            <Margin top={28 + line * 0.15}>{now.date}{"\n"}{now.time}</Margin>
            <Text style={{ ...handText, fontFamily: HAND_BOLD, color: PAPER.inkSoft }} accessibilityRole="header">{cat}</Text>
            {how === "Type" ? (
              <TextInput value={text} onChangeText={setText} multiline placeholder="Write here…" placeholderTextColor={PAPER.pencil}
                accessibilityLabel="Note" textAlignVertical="top" scrollEnabled={false}
                style={{ ...handText, minHeight: line * 7, padding: 0, margin: 0, borderWidth: 0, outlineStyle: "none" } as never} />
            ) : (
              <View style={{ marginLeft: -(MARGIN + 6), marginRight: -16, gap: 6 }}>
                <SignaturePad key={padKey} page value={ink} onChange={setInk} label="Handwriting page" />
                <View style={{ paddingLeft: MARGIN + 6, paddingRight: 16 }}>
                  <TextInput value={text} onChangeText={setText} placeholder="Title (optional, makes it searchable)" placeholderTextColor={PAPER.pencil}
                    accessibilityLabel="Title" style={{ ...handText, padding: 0, borderWidth: 0, outlineStyle: "none" } as never} />
                </View>
              </View>
            )}
            {dated ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ ...handText, fontFamily: HAND_BOLD, color: PAPER.inkSoft }}>Date:</Text>
                <TextInput value={due} onChangeText={setDue} placeholder="YYYY-MM-DD" placeholderTextColor={PAPER.pencil} accessibilityLabel="Date, reminder at 9 AM"
                  keyboardType="numbers-and-punctuation" style={{ ...handText, flex: 1, padding: 0, borderWidth: 0, outlineStyle: "none" } as never} />
              </View>
            ) : null}
          </Sheet>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", paddingHorizontal: 4 }}>
            <ModeSwitch value={how} onChange={setHow} />
            <Pressable onPress={add} disabled={saving || (how === "Type" ? !text.trim() : !ink)} accessibilityRole="button" accessibilityLabel="Save page"
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, minHeight: 48, borderRadius: 24, backgroundColor: c.accent,
                opacity: saving || (how === "Type" ? !text.trim() : !ink) ? 0.45 : pressed ? 0.85 : 1 })}>
              <Icon name="checkmark" size={18} color="#1B1405" />
              <Text style={{ color: "#1B1405", fontWeight: "800", fontSize: 16 }}>Save page</Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      <H>Notes</H>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card, borderRadius: 24, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, minHeight: 48 }}>
        <Icon name="search" size={18} color={c.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search your notes" placeholderTextColor={c.faint} accessibilityLabel="Search notes"
          style={{ flex: 1, color: c.text, fontSize: 16, paddingVertical: 10, outlineStyle: "none" } as never} />
        {q ? <Pressable onPress={() => setQ("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={c.muted} /></Pressable> : null}
      </View>
      <Chips scroll options={["All", "Upcoming", "Favorites"] as const} value={filter} onChange={setFilter} />
      {list.length === 0 ? <Empty icon="book-outline" title="No notes here" text="Write on the pad above. Court dates and follow-ups with a date show under Upcoming." /> : list.slice(0, shown).map((n, i, arr) => {
        const s = stamp(n.at);
        const look = CAT_LOOK[n.category as Cat];
        const day = filter === "Upcoming" ? null : dayLabel(n.at);
        const newDay = day && (i === 0 || dayLabel(arr[i - 1].at) !== day);
        return (
          <View key={n.id} style={{ gap: 10 }}>
          {newDay ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: i === 0 ? 0 : 8 }}>
              <Text style={{ color: c.accentText, fontFamily: HAND_BOLD, fontSize: 19 }} accessibilityRole="header">{day}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
            </View>
          ) : null}
          <Sheet flag={TAB[n.category as Cat] ?? TAB["Shift note"]}>
            <Margin top={14 + line * 0.15}>{s.date}{"\n"}{s.time}</Margin>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: line, paddingRight: 22 }}>
              <Icon name={look?.[0] ?? "document-text"} size={15} color={PAPER.inkSoft} />
              <Text style={{ ...handText, fontFamily: HAND_BOLD, color: PAPER.inkSoft, flex: 1 }} numberOfLines={1}>
                {n.category}
              </Text>
              <Pressable onPress={() => { tap(); setNotes(notes.map((x) => (x.id === n.id ? { ...x, favorite: !x.favorite } : x))); }} hitSlop={12}
                accessibilityRole="button" accessibilityLabel={n.favorite ? "Remove star" : "Star this note"} accessibilityState={{ selected: n.favorite }}>
                <Icon name={n.favorite ? "star" : "star-outline"} size={21} color={n.favorite ? "#D9901A" : PAPER.pencil} />
              </Pressable>
              <Pressable onPress={() => Alert.alert("Delete this note?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: async () => { if (n.reminderId) await cancel([n.reminderId]); setNotes(notes.filter((x) => x.id !== n.id)); } }])}
                hitSlop={12} accessibilityRole="button" accessibilityLabel="Delete note">
                <Icon name="trash-outline" size={19} color={PAPER.pencil} />
              </Pressable>
            </View>
            {n.dueDate ? <Text style={{ ...handText, fontFamily: HAND_BOLD, color: n.dueDate >= today ? "#C2362F" : PAPER.pencil }}>{n.dueDate >= today ? "Due" : "Was due"} {new Date(n.dueDate + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</Text> : null}
            {n.text ? <Text selectable style={handText}>{n.text}</Text> : null}
            {n.ink ? <View style={{ marginLeft: -(MARGIN + 6), marginRight: -16 }}><InkView value={n.ink} /></View> : null}
          </Sheet>
          </View>
        );
      })}
      {list.length > shown ? <Button kind="ghost" label={`Show more (${list.length - shown} older)`} onPress={() => setShown(shown + 40)} /> : null}
      <P muted small>Notes are timestamped and stay on this phone. Personal notes may be discoverable in court; follow your agency's rules.</P>
    </Screen>
  );
}
