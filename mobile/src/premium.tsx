import { LinearGradient } from "expo-linear-gradient";
import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Easing, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop, LinearGradient as SvgLinear } from "react-native-svg";
import { elapsed, onDuty, Shift } from "./core/shift";
import { HueKey, usePalette } from "./theme";
import { toolById } from "./tools";
import { Icon, tap, Text, useReducedMotion } from "./ui";

const W = 390; // the scene is drawn on a 390-wide canvas and scaled to the screen

/** Two values that trade places: red on, blue off, then the reverse. Steady when motion is reduced. */
function useLightBar() {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { v.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 120, useNativeDriver: true }),
      Animated.delay(330),
      Animated.timing(v, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.delay(330),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, v]);
  return {
    red: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.18] }),
    blue: v.interpolate({ inputRange: [0, 1], outputRange: [0.18, 1] }),
  };
}

/**
 * The night-patrol scene at the top of Home: a city skyline with lit windows, the moon and a
 * patrol car whose light bar washes the street red and blue. In daylight mode it's dusk.
 * Purely decorative, hidden from screen readers.
 */
export function NightScene({ height = 300, children }: { height?: number; children?: ReactNode }) {
  const c = usePalette();
  const day = c.scheme === "light";
  const { red, blue } = useLightBar();
  const road = height - 114;
  // Drawn 1:1 at the screen's width: the skyline repeats on wide screens instead of being blown up and cropped.
  const [vw, setVw] = useState(Math.max(W, Math.round(Dimensions.get("window").width)));
  const sky = day ? ["#1B3A6B", "#2C4F86", "#E79A5B"] : ["#050914", "#0D1A33", "#1B2E57"];
  const towers = useMemo(() => {
    const spec: [number, number, number][] = [[0, 48, 120], [52, 36, 170], [92, 60, 90], [156, 40, 200], [200, 70, 130], [274, 34, 160], [312, 50, 105], [366, 40, 140]];
    const reps = Math.ceil(vw / 410);
    const all: [number, number, number][] = [];
    for (let r = 0; r < reps; r++) for (const [x, w, h] of spec) all.push([x + r * 410, w, (h * (r % 2 ? 0.85 : 1) + (r % 3) * 14) | 0]);
    return all.map(([x, w, h], k) => {
      const windows: { x: number; y: number; lit: boolean }[] = [];
      for (let i = 0; i < Math.max(1, Math.floor((w - 8) / 11)); i++)
        for (let j = 0; j < Math.max(1, Math.floor(h / 14)); j++) windows.push({ x: x + 6 + i * 11, y: road - h + 10 + j * 14, lit: (i * 7 + j * 3 + x + k) % 5 === 0 });
      return { x, w, h, windows };
    });
  }, [road, vw]);
  const svgProps = { width: "100%" as const, height, viewBox: `0 0 ${vw} ${height}`, preserveAspectRatio: "xMidYMax slice" as const };
  const carX = vw / 2 - 45; // centered (on a phone this lands where the original drawing had it)
  const car = `translate(${carX},${height - 168}) scale(.82)`;
  const moonX = vw - 118; // low between the towers, clear of the top-right buttons
  return (
    <View style={{ height, overflow: "hidden" }} onLayout={(e) => { const w = Math.max(W, Math.round(e.nativeEvent.layout.width)); if (w !== vw) setVw(w); }}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg {...svgProps}>
          <Defs>
            <SvgLinear id="sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={sky[0]} /><Stop offset="0.6" stopColor={sky[1]} /><Stop offset="1" stopColor={sky[2]} /></SvgLinear>
          </Defs>
          <Rect width={vw} height={height} fill="url(#sky)" />
          <Circle cx={moonX} cy={112} r={70} fill={day ? "#FFD08A" : "#9DB4DA"} opacity={0.1} />
          {towers.map((t) => (
            <G key={t.x}>
              <Rect x={t.x} y={road - t.h} width={t.w} height={t.h + 30} fill={day ? "#22385F" : "#0F1E3A"} />
              {t.windows.map((w, i) => <Rect key={i} x={w.x} y={w.y} width={5} height={7} fill={w.lit ? "#F6C86B" : day ? "#30486F" : "#1B2D50"} opacity={0.9} />)}
            </G>
          ))}
          <Rect y={road} width={vw} height={114} fill={day ? "#1A2B48" : "#070C18"} />
          <G transform={car}>
            <Path d="M8 46 L22 24 Q28 14 44 13 L110 13 Q126 14 134 24 L150 40 Q160 42 162 52 L162 60 L0 60 L0 52 Q0 46 8 46Z" fill="#0A0F1A" />
            <Path d="M30 26 L44 17 L74 17 L74 33 L24 33Z M80 17 L108 17 Q120 18 128 33 L80 33Z" fill="#2B4A7A" opacity={0.8} />
            <Rect x={0} y={40} width={162} height={6} fill="#E5EBF3" opacity={0.85} />
            <Circle cx={34} cy={60} r={12} fill="#05070C" stroke="#3A4558" strokeWidth={3} />
            <Circle cx={128} cy={60} r={12} fill="#05070C" stroke="#3A4558" strokeWidth={3} />
            <Path d="M162 48 L240 38 L240 66 Z" fill="#FFF3C4" opacity={0.18} />
          </G>
        </Svg>
        {/* Light bar: each color is its own layer so it can flash without redrawing the city. */}
        {([["r", red, "#EF4444", -0.22, 58, "#FF4D4D"], ["b", blue, "#3B82F6", 0.22, 82, "#4D8DFF"]] as const).map(([id, op, col, off, lampX, lamp]) => (
          <Animated.View key={id} style={[StyleSheet.absoluteFill, { opacity: op }]}>
            <Svg {...svgProps}>
              <Defs>
                <RadialGradient id={`g${id}`} cx={(carX + 81) / vw + off * (W / vw)} cy={0.78} r={0.5 * Math.min(1, W / vw) + 0.1 * (1 - Math.min(1, W / vw))}><Stop offset="0" stopColor={col} stopOpacity={day ? 0.6 : 0.75} /><Stop offset="1" stopColor={col} stopOpacity={0} /></RadialGradient>
              </Defs>
              <Rect width={vw} height={height} fill={`url(#g${id})`} />
              <G transform={car}><Rect x={lampX} y={5} width={22} height={8} rx={2} fill={lamp} /></G>
            </Svg>
          </Animated.View>
        ))}
        {/* Fade into the page so the cards below sit on solid ground. */}
        <LinearGradient colors={["rgba(0,0,0,0)", c.bg]} locations={[0.55, 1]} style={StyleSheet.absoluteFill} />
      </View>
      {children}
    </View>
  );
}

/** A gold seven-point star badge. */
export function BadgeEmblem({ size = 58 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 60 60" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <SvgLinear id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE7A3" /><Stop offset="0.45" stopColor="#E9B44C" /><Stop offset="0.7" stopColor="#B9802A" /><Stop offset="1" stopColor="#F6D27A" />
        </SvgLinear>
      </Defs>
      <Path d="M30 3 L36 12 L47 9 L46 20 L56 26 L48 34 L52 45 L41 46 L36 56 L30 49 L24 56 L19 46 L8 45 L12 34 L4 26 L14 20 L13 9 L24 12Z" fill="url(#gold)" stroke="#7A5418" strokeWidth={1} />
      <Circle cx={30} cy={30} r={12} fill="#0E1A30" stroke="#F6D27A" strokeWidth={1.5} />
      <Path d="M30 22 l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#F6D27A" />
    </Svg>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A progress ring that fills on first show, with the value in the middle and a label beside it. */
export function Ring({ value, label, fraction, color, size = 54 }: { value: string; label: string; fraction: number; color: string; size?: number }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const r = size / 2 - 5;
  const C = 2 * Math.PI * r;
  const f = Math.max(0.02, Math.min(1, fraction));
  const v = useRef(new Animated.Value(reduced ? f : 0)).current;
  useEffect(() => {
    if (reduced) { v.setValue(f); return; }
    Animated.timing(v, { toValue: f, duration: 1100, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [f, reduced, v]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }} accessible accessibilityLabel={label ? `${label}: ${value}` : value}>
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.scheme === "dark" ? "rgba(255,255,255,0.09)" : "#E8ECF2"} strokeWidth={6} />
          <AnimatedCircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round"
            strokeDasharray={`${C} ${C}`} strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [C, 0] })} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
        </Svg>
        <Text condensed style={{ color: c.text, fontSize: value.length > 3 ? 14 : 17, fontWeight: "700" }}>{value}</Text>
      </View>
      {label ? <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: "600" }}>{label}</Text> : null}
    </View>
  );
}

/** A slow band of light that sweeps across the duty card, like light across a badge. */
function Sheen() {
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !w) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, w, v]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={{ position: "absolute", top: -20, bottom: -20, width: w * 0.38, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.5, w * 1.2] }) }, { skewX: "-20deg" }] }}>
        <LinearGradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.22)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/**
 * The duty card: badge, shift clock and what you've done this shift. Off duty it offers
 * Start shift; on duty, End shift. The clock is the time since you tapped Start.
 */
export function DutyCard({ shift, callSign, reports, mastery, onStart, onEnd }: {
  shift: Shift; callSign?: string; reports: number; mastery: number; onStart: () => void; onEnd: () => void;
}) {
  const c = usePalette();
  const dark = c.scheme === "dark";
  const on = onDuty(shift);
  // With very large text the clock gets its own full-width row instead of sharing one with the badge.
  const big = (useWindowDimensions().fontScale || 1) >= 1.3;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  const status = on ? "On duty" : "Off duty";
  const clock = on ? elapsed(shift, now) : "00:00:00";
  return (
    <View style={{ borderRadius: 26, shadowColor: "#000", shadowOpacity: dark ? 0.55 : 0.2, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 10 }}>
      <LinearGradient colors={dark ? ["#22304F", "#33476F", "#1A2640", "#101A2E"] : ["#FFFFFF", "#F4F7FC", "#E9EEF7"]} locations={dark ? [0, 0.35, 0.6, 1] : [0, 0.4, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: 26, padding: 16, paddingHorizontal: 18, overflow: "hidden", borderWidth: 1, borderColor: dark ? "rgba(255,255,255,0.16)" : "#FFFFFF" }}>
        {/* A faint holographic tint, like the foil on an ID card. */}
        <LinearGradient colors={["rgba(255,120,120,0.10)", "rgba(120,170,255,0.14)", "rgba(120,255,200,0.08)", "rgba(255,220,120,0.10)"]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <Sheen />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          {!big ? <BadgeEmblem size={58} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexWrap: big ? "wrap" : "nowrap", rowGap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? "#2FD9A0" : c.faint, shadowColor: "#2FD9A0", shadowOpacity: on ? 0.9 : 0, shadowRadius: 6 }} />
              <Text style={{ color: on ? (dark ? "#A7F3D0" : "#0A7F5E") : c.muted, fontSize: 12, fontWeight: "700", letterSpacing: 1.2 }}>{status.toUpperCase()}</Text>
              {callSign ? <Text style={{ color: dark ? "#9FB0CC" : c.muted, fontSize: 12, fontWeight: "600", letterSpacing: 0.8, flexShrink: 1 }} numberOfLines={1}>· {callSign.toUpperCase()}</Text> : null}
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => { tap(); (on ? onEnd : onStart)(); }} accessibilityRole="button" accessibilityLabel={on ? "End shift" : "Start shift"} hitSlop={8}
                style={({ pressed }) => ({ borderRadius: 12, overflow: "hidden", opacity: pressed ? 0.85 : 1 })}>
                {on ? (
                  <View style={{ paddingVertical: 7, paddingHorizontal: 11, backgroundColor: dark ? "rgba(255,255,255,0.1)" : "#0F1B2E", borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)" }}>
                    <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>End shift</Text>
                  </View>
                ) : (
                  <LinearGradient colors={c.hues.amber.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 7, paddingHorizontal: 11 }}>
                    <Text style={{ color: c.onAccent, fontSize: 13, fontWeight: "700" }}>Start shift</Text>
                  </LinearGradient>
                )}
              </Pressable>
            </View>
            <Text condensed numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25} style={{ color: c.text, fontSize: 46, lineHeight: 50, fontWeight: "700", letterSpacing: 1, fontVariant: ["tabular-nums"], opacity: on ? 1 : 0.45 }}
              accessibilityLabel={on ? `Shift time ${clock}` : "Off duty"}>{clock}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 14, flexWrap: "wrap", rowGap: 8 }}>
          <Ring value={String(reports)} label="Reports" fraction={reports / 5} color="#4FA3FF" />
          <Ring value={String(shift.lookups)} label="Lookups" fraction={shift.lookups / 10} color="#FFC24D" />
          <Ring value={`${mastery}%`} label="Mastery" fraction={mastery / 100} color="#2FD9A0" />
        </View>
      </LinearGradient>
    </View>
  );
}

/** The section number on its own ("22.01" from "Tex. Penal Code § 22.01"), for the watermark. */
export function sectionNumber(citation: string): string {
  const m = citation.match(/([0-9][0-9A-Za-z.:-]*)\s*$/);
  return m ? m[1].replace(/[.:-]$/, "") : "";
}

/**
 * Header for one law: a warm full-color panel with the status, the offense name large, the
 * citation, and the section number as a giant watermark behind it.
 */
export function LawHero({ title, citation, status, statusTone, place, effective }: {
  title: string; citation: string; status: string; statusTone?: "success" | "warn" | "danger"; place: string; effective?: string;
}) {
  const num = sectionNumber(citation);
  const pill = statusTone === "danger" ? ["rgba(248,113,113,0.2)", "#FFD0D0"] : statusTone === "warn" ? ["rgba(255,194,77,0.22)", "#FFE3A6"] : ["rgba(47,217,160,0.2)", "#B4F5DC"];
  return (
    <View style={{ borderRadius: 28, shadowColor: "#E0561B", shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
      <LinearGradient colors={["#3A1A08", "#5A1E12", "#2A0E18"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 20, paddingTop: 18, overflow: "hidden", minHeight: 190 }}>
        <LinearGradient colors={["rgba(245,158,11,0.55)", "rgba(245,158,11,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={["rgba(239,68,68,0.5)", "rgba(239,68,68,0)"]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.7 }} style={StyleSheet.absoluteFill} />
        {num ? <Text condensed style={{ position: "absolute", right: -8, bottom: -26, fontSize: 132, lineHeight: 140, fontWeight: "700", color: "rgba(255,255,255,0.08)", letterSpacing: -3 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" numberOfLines={1}>{num}</Text> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pill[0], borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: pill[1] }} />
            <Text style={{ color: pill[1], fontSize: 12, fontWeight: "700", letterSpacing: 0.6 }}>{status.toUpperCase()}</Text>
          </View>
          <View style={{ backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: "#F7E9DC", fontSize: 12, fontWeight: "700", letterSpacing: 0.6 }}>{place.toUpperCase()}</Text>
          </View>
        </View>
        <Text condensed selectable style={{ color: "#FFFFFF", fontSize: title.length > 40 ? 30 : 42, lineHeight: title.length > 40 ? 34 : 46, fontWeight: "700", marginTop: 14 }} accessibilityRole="header">{title}</Text>
        <Text condensed selectable style={{ color: "#FFC56B", fontSize: 21, fontWeight: "600", letterSpacing: 0.4, marginTop: 2 }}>{citation}</Text>
        {effective ? <Text style={{ color: "#E8CDB8", fontSize: 13, marginTop: 8 }}>Effective {effective}</Text> : null}
      </LinearGradient>
    </View>
  );
}

/** A compact full-color action tile (Ask, Source, Versions) for a row of two or three. */
export function MiniAction({ label, icon, hue, onPress }: { label: string; icon: React.ComponentProps<typeof Icon>["name"]; hue: HueKey; onPress: () => void }) {
  const c = usePalette();
  const h = c.hues[hue];
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, borderRadius: 20, opacity: pressed ? 0.88 : 1, shadowColor: h.solid[1], shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 5 })}>
      <LinearGradient colors={h.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 78, borderRadius: 20, padding: 12, justifyContent: "space-between" }}>
        <Icon name={icon} size={20} color={h.fg} />
        <Text style={{ color: h.fg, fontSize: 13.5, fontWeight: "700" }} numberOfLines={2}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/**
 * The colored header at the top of every tool screen: the tool's own icon and color (the same as on the
 * Tools grid), a large title, one line saying what the screen is for, and an optional figure on the right
 * ("3 drafts"). Replaces the plain navigation title so each tool feels like its own place.
 */
export function ToolHero({ id, title, sub, stat, statLabel }: { id: string; title?: string; sub?: string; stat?: string | number; statLabel?: string }) {
  const c = usePalette();
  const t = toolById(id);
  const base = c.hues[t?.hue ?? "slate"];
  // Slate tools (Forms, Calculators, Settings) get a steel-blue header instead of flat grey.
  const hue = t?.hue === "slate" || !t ? { ...base, solid: ["#4A5B78", "#25324A"] as [string, string], fg: "#FFFFFF" } : base;
  const icon = (t?.icon ?? "apps") as React.ComponentProps<typeof Icon>["name"];
  return (
    <View style={{ borderRadius: 26, shadowColor: hue.solid[1], shadowOpacity: c.scheme === "dark" ? 0.45 : 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 7 }}>
      <LinearGradient colors={hue.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, padding: 18, overflow: "hidden", minHeight: 112, justifyContent: "center" }}>
        <LinearGradient colors={["rgba(255,255,255,0.22)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.9 }} style={StyleSheet.absoluteFill} />
        <View style={{ position: "absolute", right: -22, bottom: -30, opacity: 0.16 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name={icon} size={150} color={hue.fg} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 54, height: 54, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.2)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={27} color={hue.fg} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text condensed style={{ color: hue.fg, fontSize: 30, lineHeight: 33, fontWeight: "700" }} accessibilityRole="header" numberOfLines={2}>{title ?? t?.title ?? id}</Text>
            <Text style={{ color: hue.fg, opacity: 0.86, fontSize: 14, lineHeight: 19 }} numberOfLines={2}>{sub ?? t?.sub ?? ""}</Text>
          </View>
          {stat !== undefined ? (
            <View style={{ alignItems: "center", minWidth: 56, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.16)" }}>
              <Text condensed style={{ color: hue.fg, fontSize: 26, lineHeight: 28, fontWeight: "700" }}>{stat}</Text>
              {statLabel ? <Text style={{ color: hue.fg, opacity: 0.85, fontSize: 11.5, fontWeight: "600" }}>{statLabel}</Text> : null}
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </View>
  );
}
