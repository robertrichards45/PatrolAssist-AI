import { Stack } from "expo-router";
import { ToolHero } from "../src/premium";
import { useMemo, useRef, useState } from "react";
import { Alert, GestureResponderEvent, PanResponder, Pressable, ScrollView, View } from "react-native";
import Svg, { G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { addPoint, FINGER_PRESSURE, parse, segments, serialize, Stroke } from "../src/core/ink";
import { esc, sharePdf } from "../src/pdf";
import { K, uid, useStored } from "../src/store";
import { elevation, HueKey, usePalette } from "../src/theme";
import { Button, Chips, Empty, Field, Group, GroupRow, Item, P, READ_MAX, Row, Screen, TwoPane, useLayout, Text, Glyph, IconName, tap } from "../src/ui";

type Kind = "car" | "truck" | "road_h" | "road_v" | "arrow" | "label" | "sign" | "north" | "ink";
/** For "ink", `text` holds the stroke (see core/ink) in drawing coordinates and x/y is how far it's been moved. */
type Shape = { id: string; kind: Kind; x: number; y: number; rot: number; text: string; measured: boolean; color?: string };
type Diagram = { id: string; title: string; shapes: Shape[]; scale: string; updatedAt: string };

const W = 340, H = 420;
const ADD: Kind[] = ["car", "truck", "road_h", "road_v", "arrow", "sign", "label", "north"];
const INKS = { black: "#15202B", red: "#D62F3A" } as const;
const ADD_ICON: Record<Exclude<Kind, "ink">, [IconName, HueKey]> = {
  car: ["car-sport", "blue"], truck: ["bus", "cyan"], road_h: ["remove", "slate"], road_v: ["reorder-two", "slate"],
  arrow: ["arrow-forward", "amber"], sign: ["warning", "rose"], label: ["text", "violet"], north: ["compass", "green"],
};
const ADD_LABEL: Record<Kind, string> = { ink: "Drawing", car: "Vehicle", truck: "Truck", road_h: "Road, across", road_v: "Road, up and down", arrow: "Direction", sign: "Sign / signal", label: "Text / measurement", north: "North" };

function ShapeSvg({ s, selected }: { s: Shape; selected: boolean }) {
  const stroke = selected ? "#D98A1E" : "#15202B";
  const body = (() => {
    switch (s.kind) {
      case "car": return <><Rect x={-14} y={-24} width={28} height={48} rx={6} fill="#cfe0ff" stroke={stroke} strokeWidth={2} /><Rect x={-10} y={-16} width={20} height={10} fill="#fff" stroke={stroke} /></>;
      case "truck": return <><Rect x={-16} y={-36} width={32} height={72} rx={4} fill="#ffe2b8" stroke={stroke} strokeWidth={2} /><Rect x={-16} y={-36} width={32} height={18} fill="#fff" stroke={stroke} /></>;
      case "road_h": return <><Rect x={-170} y={-30} width={340} height={60} fill="#d9d9d9" /><Line x1={-170} y1={0} x2={170} y2={0} stroke="#f5c542" strokeWidth={2} strokeDasharray="12,8" /></>;
      case "road_v": return <><Rect x={-30} y={-210} width={60} height={420} fill="#d9d9d9" /><Line x1={0} y1={-210} x2={0} y2={210} stroke="#f5c542" strokeWidth={2} strokeDasharray="12,8" /></>;
      case "arrow": return <><Line x1={0} y1={28} x2={0} y2={-18} stroke={stroke} strokeWidth={3} /><Polygon points="0,-30 -9,-14 9,-14" fill={stroke} /></>;
      case "sign": return <><Polygon points="-10,-4 -4,-10 4,-10 10,-4 10,4 4,10 -4,10 -10,4" fill="#e5484d" stroke={stroke} /></>;
      case "north": return <><Polygon points="0,-22 -8,6 0,0 8,6" fill={stroke} /><SvgText x={0} y={22} fontSize={14} fill={stroke} textAnchor="middle">N</SvgText></>;
      case "label": return <SvgText x={0} y={5} fontSize={13} fill={stroke} textAnchor="middle">{s.text || "Label"}{s.measured ? "" : " (est.)"}</SvgText>;
      case "ink": return <>{parse(s.text).strokes.flatMap((st, i) => segments(st, 2.2).map((g, j) => <Path key={`${i}-${j}`} d={g.d} stroke={selected ? "#D98A1E" : s.color ?? INKS.black} strokeWidth={g.w} fill="none" strokeLinecap="round" />))}</>;
    }
  })();
  if (s.kind === "ink") return <G transform={`translate(${s.x},${s.y})`}>{body}</G>;
  return <G transform={`translate(${s.x},${s.y}) rotate(${s.rot})`}>{body}{s.text && s.kind !== "label" ? <SvgText x={0} y={s.kind === "truck" ? 50 : 38} fontSize={12} fill={stroke} textAnchor="middle">{s.text}</SvgText> : null}</G>;
}

const toSvgString = (d: Diagram) => {
  // Static SVG for PDF export, mirroring ShapeSvg.
  const g = (s: Shape, inner: string) => `<g transform="translate(${s.x},${s.y}) rotate(${s.rot})">${inner}${s.text && s.kind !== "label" ? `<text x="0" y="${s.kind === "truck" ? 50 : 38}" font-size="12" text-anchor="middle">${esc(s.text)}</text>` : ""}</g>`;
  const inner: Record<Kind, (s: Shape) => string> = {
    car: () => `<rect x="-14" y="-24" width="28" height="48" rx="6" fill="#cfe0ff" stroke="#000" stroke-width="2"/>`,
    truck: () => `<rect x="-16" y="-36" width="32" height="72" rx="4" fill="#ffe2b8" stroke="#000" stroke-width="2"/>`,
    road_h: () => `<rect x="-170" y="-30" width="340" height="60" fill="#d9d9d9"/><line x1="-170" y1="0" x2="170" y2="0" stroke="#f5c542" stroke-width="2" stroke-dasharray="12,8"/>`,
    road_v: () => `<rect x="-30" y="-210" width="60" height="420" fill="#d9d9d9"/><line x1="0" y1="-210" x2="0" y2="210" stroke="#f5c542" stroke-width="2" stroke-dasharray="12,8"/>`,
    arrow: () => `<line x1="0" y1="28" x2="0" y2="-18" stroke="#000" stroke-width="3"/><polygon points="0,-30 -9,-14 9,-14"/>`,
    sign: () => `<polygon points="-10,-4 -4,-10 4,-10 10,-4 10,4 4,10 -4,10 -10,4" fill="#e5484d"/>`,
    north: () => `<polygon points="0,-22 -8,6 0,0 8,6"/><text x="0" y="22" font-size="14" text-anchor="middle">N</text>`,
    label: (s) => `<text x="0" y="5" font-size="13" text-anchor="middle">${esc(s.text || "Label")}${s.measured ? "" : " (est.)"}</text>`,
    ink: (s) => parse(s.text).strokes.flatMap((st) => segments(st, 2.2)).map((g) => `<path d="${g.d}" stroke="${s.color === INKS.red ? INKS.red : "#000"}" stroke-width="${g.w}" fill="none" stroke-linecap="round"/>`).join(""),
  };
  const order = (k: Kind) => (k.startsWith("road") ? 0 : 1);
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" style="border:1px solid #999;background:#f4f1e8">${[...d.shapes].sort((a, b) => order(a.kind) - order(b.kind)).map((s) => (s.kind === "ink" ? `<g transform="translate(${s.x},${s.y})">${inner.ink(s)}</g>` : g(s, inner[s.kind](s)))).join("")}</svg>`;
};

/** Ink is hit by its bounding box (plus a little margin); other items by their footprint around x/y. */
function hits(s: Shape, x: number, y: number): boolean {
  if (s.kind === "ink") {
    const pts = parse(s.text).strokes.flat();
    if (!pts.length) return false;
    const xs = pts.map((p) => p.x + s.x), ys = pts.map((p) => p.y + s.y);
    return x >= Math.min(...xs) - 10 && x <= Math.max(...xs) + 10 && y >= Math.min(...ys) - 10 && y <= Math.max(...ys) + 10;
  }
  return Math.abs(s.x - x) < (s.kind.startsWith("road") ? 30 : 26) && Math.abs(s.y - y) < (s.kind.startsWith("road") ? 30 : 40);
}
/** iOS reports touch force 0–1: above zero means Apple Pencil. */
const forceOf = (e: GestureResponderEvent) => { const f = (e.nativeEvent as unknown as { force?: number }).force; return typeof f === "number" && Number.isFinite(f) ? f : 0; };

export default function DiagramScreen() {
  const c = usePalette();
  const [diagrams, setDiagrams] = useStored<Diagram[]>(K.diagrams, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [undo, setUndo] = useState<Shape[][]>([]);
  const [redo, setRedo] = useState<Shape[][]>([]);
  const d = diagrams.find((x) => x.id === openId);
  const dRef = useRef(d); dRef.current = d;
  const selRef = useRef(sel); selRef.current = sel;
  const drag = useRef<{ id: string; ox: number; oy: number; sx: number; sy: number } | null>(null);
  // Drawing: Apple Pencil always draws; a finger draws only when Draw is on (phones, or no pencil).
  const [penOn, setPenOn] = useState(false);
  const [ink, setInk] = useState<keyof typeof INKS>("black");
  const [liveInk, setLiveInk] = useState<Stroke>([]);
  const penRef = useRef(penOn); penRef.current = penOn;
  const inkRef = useRef(ink); inkRef.current = ink;
  const stroke = useRef<Stroke | null>(null);
  // Canvas scales to the screen (phone, unfolded foldable, tablet). Shapes keep 340x420 drawing
  // coordinates, so a diagram looks the same folded or unfolded and in the PDF.
  const { width, height, split: wide } = useLayout();
  // On iPad and unfolded foldables the canvas gets 62% of the width, so there is room to draw with Apple Pencil.
  const avail = wide ? (width - 32) * 0.62 - 32 : Math.min(width - 32, READ_MAX - 32);
  const k = Math.max(0.5, Math.min(avail / W, (height - 170) / H));
  const kRef = useRef(k); kRef.current = k;

  const commit = (shapes: Shape[], record = true) => {
    if (!dRef.current) return;
    if (record) { setUndo((u) => [...u.slice(-30), dRef.current!.shapes]); setRedo([]); }
    setDiagrams((all) => all.map((x) => (x.id === dRef.current!.id ? { ...x, shapes, updatedAt: new Date().toISOString() } : x)));
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const x = e.nativeEvent.locationX / kRef.current, y = e.nativeEvent.locationY / kRef.current;
      const f = forceOf(e);
      if (f > 0 || penRef.current) {
        stroke.current = [{ x, y, p: f > 0 ? Math.min(1, f) : FINGER_PRESSURE }];
        drag.current = null; setSel(null); setLiveInk(stroke.current);
        return;
      }
      stroke.current = null;
      const shapes = dRef.current?.shapes ?? [];
      const hit = [...shapes].reverse().find((s) => hits(s, x, y));
      setSel(hit?.id ?? null);
      drag.current = hit ? { id: hit.id, ox: hit.x, oy: hit.y, sx: x, sy: y } : null;
      if (hit) setUndo((u) => [...u.slice(-30), shapes]);
    },
    onPanResponderMove: (e, g) => {
      if (stroke.current) {
        const f = forceOf(e);
        stroke.current = addPoint(stroke.current, { x: e.nativeEvent.locationX / kRef.current, y: e.nativeEvent.locationY / kRef.current, p: f > 0 ? Math.min(1, f) : FINGER_PRESSURE }, 1);
        setLiveInk(stroke.current);
        return;
      }
      const dr = drag.current; if (!dr || !dRef.current) return;
      // Items stay on the canvas; a drawing's x/y is an offset, so it may move left or up too.
      const lo = (s: Shape, n: number) => (s.kind === "ink" ? -n : 0);
      const shapes = dRef.current.shapes.map((s) => (s.id === dr.id ? { ...s, x: Math.max(lo(s, W), Math.min(W, dr.ox + g.dx / kRef.current)), y: Math.max(lo(s, H), Math.min(H, dr.oy + g.dy / kRef.current)) } : s));
      commit(shapes, false);
    },
    onPanResponderRelease: () => {
      drag.current = null;
      if (stroke.current && dRef.current) {
        const st = stroke.current; stroke.current = null; setLiveInk([]);
        commit([...dRef.current.shapes, { id: uid(), kind: "ink", x: 0, y: 0, rot: 0, text: serialize([st]), measured: true, color: INKS[inkRef.current] }]);
      }
    },
    onPanResponderTerminate: () => { stroke.current = null; drag.current = null; setLiveInk([]); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  if (!d) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "" }} />
      <ToolHero id="diagram" />
        <Button label="New diagram" onPress={() => { const n: Diagram = { id: uid(), title: `Diagram ${diagrams.length + 1}`, shapes: [{ id: uid(), kind: "north", x: 310, y: 40, rot: 0, text: "", measured: true }], scale: "Not to scale", updatedAt: new Date().toISOString() }; setDiagrams([n, ...diagrams]); setOpenId(n.id); }} />
        {diagrams.length === 0 ? <Empty icon="car-sport-outline" title="No diagrams yet" text="Tap New diagram to sketch a crash or scene. Press and hold a saved diagram to delete it." /> : <Group title="Saved">{diagrams.map((x) => <GroupRow key={x.id} icon="map-outline" title={x.title} sub={`${x.shapes.length} item${x.shapes.length === 1 ? "" : "s"} · ${new Date(x.updatedAt).toLocaleString()}`} onPress={() => setOpenId(x.id)} onLongPress={() => setDiagrams(diagrams.filter((y) => y.id !== x.id))} />)}</Group>}
        <P muted small>Scene sketches for reports, not engineering reconstructions. Label estimates as estimates.</P>
      </Screen>
    );
  }
  const s = d.shapes.find((x) => x.id === sel);
  const update = (p: Partial<Shape>) => commit(d.shapes.map((x) => (x.id === sel ? { ...x, ...p } : x)));

  const canvas = (
    <>
      <Stack.Screen options={{ title: d.title }} />
      <View {...pan.panHandlers} style={{ width: W * k, height: H * k, alignSelf: "center", backgroundColor: "#F7F8F6", borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
        <Svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`}>
          {[...d.shapes].sort((a, b) => (a.kind.startsWith("road") ? 0 : 1) - (b.kind.startsWith("road") ? 0 : 1)).map((x) => <ShapeSvg key={x.id} s={x} selected={x.id === sel} />)}
          {liveInk.length ? segments(liveInk, 2.2).map((g, j) => <Path key={j} d={g.d} stroke={INKS[ink]} strokeWidth={g.w} fill="none" strokeLinecap="round" />) : null}
        </Svg>
      </View>
      <P muted small>{penOn ? "Draw with your finger or Apple Pencil. Turn Draw off to move items." : "Apple Pencil draws; a finger selects and drags items."}</P>
    </>
  );
  const add = (k: Kind) => {
            // Roads go through the middle; everything else lands around it (one per corner, then further out) so new items never stack.
            const isRoad = String(k).startsWith("road");
            const placed = d.shapes.filter((x) => !String(x.kind).startsWith("road") && x.kind !== "north").length;
            const ang = (Math.PI / 4) + (placed % 4) * (Math.PI / 2), rad = 62 + Math.floor(placed / 4) * 44;
            const n: Shape = { id: uid(), kind: k, x: isRoad ? W / 2 : W / 2 + Math.cos(ang) * rad, y: isRoad ? H / 2 : H / 2 + Math.sin(ang) * rad, rot: 0, text: k === "car" ? `V${d.shapes.filter((x) => x.kind === "car" || x.kind === "truck").length + 1}` : "", measured: false }; commit([...d.shapes, n]); setSel(n.id); };
  const tools = (
    <>
      {/* The parts bin: one colored tile per item, swipe for more. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 4 }}>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: penOn }} accessibilityLabel="Draw with finger"
          onPress={() => { tap(); setPenOn(!penOn); }}
          style={({ pressed }) => [{ width: 84, alignItems: "center", gap: 6, paddingVertical: 10, borderRadius: 18, backgroundColor: penOn ? c.accentSoft : pressed ? c.cardAlt : c.card, borderWidth: 1.5, borderColor: penOn ? c.accent : "transparent" }, elevation(c)]}>
          <Glyph icon="brush" hue="amber" size={38} />
          <Text style={{ color: c.text, fontSize: 12, fontWeight: "700", textAlign: "center" }}>{penOn ? "Draw: on" : "Draw"}</Text>
        </Pressable>
        {(["black", "red"] as const).map((col) => (
          <Pressable key={col} accessibilityRole="radio" accessibilityState={{ selected: ink === col }} accessibilityLabel={`${col === "black" ? "Black" : "Red"} ink`}
            onPress={() => { tap(); setInk(col); }}
            style={({ pressed }) => [{ width: 58, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 18, backgroundColor: pressed ? c.cardAlt : c.card }, elevation(c)]}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: INKS[col], borderWidth: ink === col ? 3 : 1, borderColor: ink === col ? c.accent : c.border }} />
            <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: "600" }}>{col === "black" ? "Black" : "Red"}</Text>
          </Pressable>
        ))}
        {ADD.map((k) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Add ${ADD_LABEL[k]}`}
            onPress={() => { tap(); add(k); }}
            style={({ pressed }) => [{ width: 84, alignItems: "center", gap: 6, paddingVertical: 10, borderRadius: 18, backgroundColor: pressed ? c.cardAlt : c.card }, elevation(c)]}>
            <Glyph icon={ADD_ICON[k as Exclude<Kind, "ink">][0]} hue={ADD_ICON[k as Exclude<Kind, "ink">][1]} size={38} />
            <Text style={{ color: c.text, fontSize: 12, fontWeight: "600", textAlign: "center" }} numberOfLines={2}>{ADD_LABEL[k]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Row>
        <Button small kind="ghost" icon="arrow-undo" label="Undo" disabled={!undo.length} onPress={() => { setRedo((r) => [...r, d.shapes]); commit(undo[undo.length - 1], false); setUndo(undo.slice(0, -1)); }} />
        <Button small kind="ghost" icon="arrow-redo" label="Redo" disabled={!redo.length} onPress={() => { setUndo((u) => [...u, d.shapes]); commit(redo[redo.length - 1], false); setRedo(redo.slice(0, -1)); }} />
      </Row>
      {s && (
        <>
          <Row wrap>
            {s.kind !== "ink" && <Button small kind="ghost" label="Rotate 45°" onPress={() => update({ rot: (s.rot + 45) % 360 })} />}
            {s.kind !== "ink" && <Button small kind="ghost" label={s.measured ? "Mark as estimate" : "Mark as measured"} onPress={() => update({ measured: !s.measured })} />}
            {s.kind === "ink" && <Button small kind="ghost" label={s.color === INKS.red ? "Make black" : "Make red"} onPress={() => update({ color: s.color === INKS.red ? INKS.black : INKS.red })} />}
            <Button small kind="danger" label={s.kind === "ink" ? "Delete drawing" : "Delete"} onPress={() => { commit(d.shapes.filter((x) => x.id !== sel)); setSel(null); }} />
          </Row>
          {s.kind !== "ink" && <Field label="Label" value={s.text} onChangeText={(t) => update({ text: t })} placeholder={s.kind === "label" ? "e.g. 42 ft skid" : "e.g. V1"} />}
        </>
      )}
      <Field label="Title" value={d.title} onChangeText={(t) => setDiagrams(diagrams.map((x) => (x.id === d.id ? { ...x, title: t } : x)))} />
      <Field label="Scale note" value={d.scale} onChangeText={(t) => setDiagrams(diagrams.map((x) => (x.id === d.id ? { ...x, scale: t } : x)))} />
      <Button label="Share as PDF" onPress={() => sharePdf(d.title, `${toSvgString(d)}<p>${esc(d.scale)}. Items marked (est.) are estimates. Not an engineering reconstruction.</p>`).catch((e) => Alert.alert("Export failed", String(e)))} />
      <Button kind="ghost" label="All diagrams" onPress={() => { setOpenId(null); setSel(null); setUndo([]); setRedo([]); }} />
    </>
  );
  // Unfolded / tablet: drawing on one half, tools on the other — nothing sits on the fold.
  return wide ? <TwoPane leftShare={0.62} left={canvas} right={tools} /> : <Screen>{canvas}{tools}</Screen>;
}
