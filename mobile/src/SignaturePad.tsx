import { useMemo, useRef, useState } from "react";
import { GestureResponderEvent, PanResponder, PixelRatio, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { addPoint, FINGER_PRESSURE, inkSvg, parse, segments, serialize, Stroke } from "./core/ink";
import { PAPER, usePalette } from "./theme";
import { Button, Icon, IconName, tap, Text } from "./ui";

/** Signatures are drawn in a 320×140 space, so the PDF shows exactly what was signed at any pad size. */
const VW = 320, SIG_H = 140, PAGE_H = 240;

/**
 * Once an Apple Pencil has touched any pad, the app treats touches without pressure (a resting
 * palm or finger) as not-ink until the officer turns that off. Shared across pads for the session.
 */
let pencilSeen = false;

/** iOS reports a touch's force normalized 0–1: above zero for Apple Pencil, zero for a finger on iPad. */
const forceOf = (e: GestureResponderEvent) => {
  const f = (e.nativeEvent as unknown as { force?: number }).force;
  return typeof f === "number" && Number.isFinite(f) ? f : 0;
};

/**
 * Signature pad with Apple Pencil support: line weight follows pencil pressure, curves are
 * smoothed, and a resting palm doesn't draw once the pencil is in use. Fingers work as before.
 */
export function SignaturePad({ value, onChange, label = "Signature pad", page = false }: {
  value: string; onChange: (d: string) => void; label?: string;
  /** A ruled notebook page for handwriting instead of a sign-here line. */
  page?: boolean;
}) {
  const VH = page ? PAGE_H : SIG_H;
  const c = usePalette();
  const initial = useMemo(() => parse(value), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [legacy, setLegacy] = useState(initial.legacy);
  const [strokes, setStrokes] = useState<Stroke[]>(initial.strokes);
  const [pencilOnly, setPencilOnly] = useState(pencilSeen);
  const live = useRef<Stroke>([]);
  const inked = useRef(false); // false while a pencil-mode touch hasn't shown pressure yet (likely a palm)
  const scale = useRef(1);
  const done = useRef<Stroke[]>(initial.strokes);
  const mode = useRef(pencilOnly);
  mode.current = pencilOnly;
  // The touch handler is created once; it reads the latest onChange through this ref.
  const emit = useRef(onChange);
  emit.current = onChange;
  const legacyRef = useRef(legacy);
  legacyRef.current = legacy;

  const point = (e: GestureResponderEvent) => {
    const f = forceOf(e);
    return { x: e.nativeEvent.locationX * scale.current, y: e.nativeEvent.locationY * scale.current, p: f > 0 ? Math.min(1, f) : FINGER_PRESSURE, f };
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false, // don't hand the stroke to the scroll view mid-signature
    onPanResponderGrant: (e) => {
      const pt = point(e);
      if (pt.f > 0 && !pencilSeen) { pencilSeen = true; setPencilOnly(true); mode.current = true; }
      inked.current = !mode.current || pt.f > 0;
      if (inked.current && legacyRef.current) { legacyRef.current = undefined; setLegacy(undefined); } // re-signing replaces an old-format signature
      live.current = inked.current ? [{ x: pt.x, y: pt.y, p: pt.p }] : [];
      setStrokes([...done.current, live.current]);
    },
    onPanResponderMove: (e) => {
      const pt = point(e);
      if (!inked.current) {
        if (pt.f <= 0) return; // still a palm: ignore
        inked.current = true;
        if (legacyRef.current) { legacyRef.current = undefined; setLegacy(undefined); }
      }
      live.current = addPoint(live.current, { x: pt.x, y: pt.y, p: pt.p });
      setStrokes([...done.current, live.current]);
    },
    onPanResponderRelease: () => {
      if (live.current.length) done.current = [...done.current, live.current];
      live.current = [];
      setStrokes(done.current);
      if (legacyRef.current && !done.current.length) return; // a palm touch on an old signature changes nothing
      emit.current(serialize(done.current));
    },
    onPanResponderTerminate: () => { live.current = []; setStrokes(done.current); },
  })).current;

  const clear = () => { done.current = []; live.current = []; setStrokes([]); setLegacy(undefined); onChange(""); };
  const undo = () => { done.current = done.current.slice(0, -1); setStrokes(done.current); onChange(serialize(done.current)); };
  const empty = !legacy && !strokes.some((s) => s.length);

  return (
    <View style={{ gap: 8 }}>
      <View {...pan.panHandlers} accessible accessibilityLabel={label} accessibilityHint="Sign with a finger or Apple Pencil"
        onLayout={(e) => { scale.current = VW / Math.max(1, e.nativeEvent.layout.width); }}
        style={page
          ? { width: "100%", aspectRatio: VW / VH, backgroundColor: PAPER.sheet, overflow: "hidden" }
          : { width: "100%", aspectRatio: VW / VH, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: "#FFFFFF", overflow: "hidden" }}>
        {page ? (
          // A sheet of the yellow ruled pad: blue rules, red margin.
          <>
            <PageRules />
            {empty ? <Text pointerEvents="none" style={{ position: "absolute", right: "5%", top: "2.5%", color: PAPER.pencil, fontSize: 15, fontFamily: "Kalam_400Regular" }}>Write with Apple Pencil or a finger</Text> : null}
          </>
        ) : (
          <>
            {/* Sign-here line and mark, like a paper form. */}
            <View pointerEvents="none" style={{ position: "absolute", left: "6%", right: "6%", bottom: "24%", height: 1, backgroundColor: "#C9D1DC" }} />
            <Text pointerEvents="none" style={{ position: "absolute", left: "6%", bottom: "26%", color: "#9AA5B4", fontSize: 18, fontWeight: "700" }}>×</Text>
            {empty ? <Text pointerEvents="none" style={{ position: "absolute", right: "6%", bottom: "10%", color: "#9AA5B4", fontSize: 12.5 }}>Sign above the line</Text> : null}
          </>
        )}
        <Svg width="100%" height="100%" viewBox={`0 0 ${VW} ${VH}`} pointerEvents="none">
          {legacy ? <Path d={legacy} stroke={page ? PAPER.ink : "#0B1426"} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          {strokes.flatMap((s, i) => segments(s).map((g, j) => <Path key={`${i}-${j}`} d={g.d} stroke={page ? PAPER.ink : "#0B1426"} strokeWidth={g.w} fill="none" strokeLinecap="round" />))}
        </Svg>
      </View>
      {page ? (
        // On the notepad: quiet pencil-colored actions written along the bottom of the page.
        <View style={{ flexDirection: "row", gap: 18, alignItems: "center", paddingLeft: 52, paddingRight: 14, backgroundColor: PAPER.sheet, minHeight: 44 }}>
          {strokes.length > 0 ? <PageAction icon="arrow-undo" label="Undo" onPress={undo} /> : null}
          {strokes.length > 0 ? <PageAction icon="trash-outline" label="Erase page" onPress={clear} /> : null}
          <View style={{ flex: 1 }} />
          {pencilOnly ? <PageAction icon="pencil" label="Pencil only" a11y="Apple Pencil mode is on: a resting hand won't draw. Tap to allow finger drawing again." onPress={() => { pencilSeen = false; setPencilOnly(false); }} /> : null}
        </View>
      ) : (
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 120 }}><Button small kind="ghost" icon="trash-outline" label="Clear" onPress={clear} /></View>
        {strokes.length > 0 && <View style={{ flex: 1, minWidth: 120 }}><Button small kind="ghost" icon="arrow-undo" label="Undo stroke" onPress={undo} /></View>}
        {pencilOnly && (
          <Pressable onPress={() => { tap(); pencilSeen = false; setPencilOnly(false); }} accessibilityRole="button"
            accessibilityLabel="Apple Pencil mode is on: a resting hand won't draw. Tap to allow finger drawing again."
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, minHeight: 42, borderRadius: 12, backgroundColor: c.hues.blue.soft }}>
            <Icon name="pencil" size={15} color={c.hues.blue.ink} />
            <Text style={{ color: c.hues.blue.ink, fontSize: 13.5, fontWeight: "700" }}>Pencil only</Text>
          </Pressable>
        )}
      </View>
      )}
    </View>
  );
}

export const signatureSvg = (d: string) => (d ? inkSvg(d, VW, SIG_H) : "<i>Not signed</i>");

/** Shows saved handwriting (a notebook page) at the card's width. */
export function InkView({ value, page = true }: { value: string; page?: boolean }) {
  const VH = page ? PAGE_H : SIG_H;
  const { strokes, legacy } = parse(value);
  return (
    <View style={{ width: "100%", aspectRatio: VW / VH, borderRadius: page ? 0 : 12, backgroundColor: page ? PAPER.sheet : "#FFFFFF", overflow: "hidden" }} accessible accessibilityLabel="Handwritten note">
      {page ? <PageRules /> : null}
      <Svg width="100%" height="100%" viewBox={`0 0 ${VW} ${VH}`}>
        {legacy ? <Path d={legacy} stroke={page ? PAPER.ink : "#0B1426"} strokeWidth={2.5} fill="none" strokeLinecap="round" /> : null}
        {strokes.flatMap((s, i) => segments(s).map((g, j) => <Path key={`${i}-${j}`} d={g.d} stroke={page ? PAPER.ink : "#0B1426"} strokeWidth={g.w} fill="none" strokeLinecap="round" />))}
      </Svg>
    </View>
  );
}

function PageAction({ icon, label, a11y, onPress }: { icon: IconName; label: string; a11y?: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={a11y ?? label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={16} color={PAPER.pencil} />
      <Text style={{ color: PAPER.pencil, fontFamily: "Kalam_700Bold", fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** Blue rules and the red double margin, drawn behind handwriting at the same spacing as the typed notepad. */
function PageRules() {
  const [h, setH] = useState(0);
  const step = Math.round(Math.min(PixelRatio.getFontScale(), 1.6) * 18 * 1.62);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {Array.from({ length: Math.max(0, Math.floor(h / step)) }, (_, i) => <View key={i} style={{ position: "absolute", left: 0, right: 0, top: (i + 1) * step - 5, height: 1, backgroundColor: PAPER.rule }} />)}
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 40, width: 1, backgroundColor: PAPER.margin }} />
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 43, width: 1, backgroundColor: PAPER.margin, opacity: 0.55 }} />
    </View>
  );
}
