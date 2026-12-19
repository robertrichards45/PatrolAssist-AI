import { LinearGradient } from "expo-linear-gradient";
import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Easing, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, G, Path, Pattern, RadialGradient, Rect, Stop, LinearGradient as SvgLinear } from "react-native-svg";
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
/**
 * The header band at the top of Home: deep navy with a faint grid and the badge as a watermark.
 * Purely decorative, hidden from screen readers. (Name kept for existing call sites.)
 */
export function NightScene({ height = 300, children }: { height?: number; children?: ReactNode }) {
  const c = usePalette();
  const dark = c.scheme === "dark";
  return (
    <View style={{ height, overflow: "hidden" }}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LinearGradient colors={dark ? ["#17294A", "#101C30", c.bg] : ["#132440", "#18304F", "#1E3A5E"]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern id="grid" width={28} height={28} patternUnits="userSpaceOnUse">
              <Path d="M28 0H0V28" fill="none" stroke="#FFFFFF" strokeOpacity={0.045} strokeWidth={1} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#grid)" />
        </Svg>
        <View style={{ position: "absolute", right: -30, top: 20, opacity: 0.04 }}><BadgeEmblem size={200} /></View>
        {dark ? <LinearGradient colors={["rgba(0,0,0,0)", c.bg]} locations={[0.55, 1]} style={StyleSheet.absoluteFill} /> : null}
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
      <LinearGradient colors={dark ? ["#17212E", "#131B26"] : ["#FFFFFF", "#FFFFFF"]} locations={[0, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: 26, padding: 16, paddingHorizontal: 18, overflow: "hidden", borderWidth: 1, borderColor: dark ? "rgba(255,255,255,0.16)" : "#FFFFFF" }}>
        {/* A faint holographic tint, like the foil on an ID card. */}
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
    <View style={{ borderRadius: 16 }}>
      <LinearGradient colors={["#18294A", "#111D33"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 20, paddingTop: 18, overflow: "hidden", minHeight: 190 }}>
        <View style={{ position: "absolute", left: 0, top: 0, right: 0, height: 3, backgroundColor: "#E3A534" }} />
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
      style={({ pressed }) => ({ flex: 1, borderRadius: 20, opacity: pressed ? 0.88 : 1, })}>
      <LinearGradient colors={h.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 78, borderRadius: 12, padding: 12, justifyContent: "space-between" }}>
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
  const hue = c.hues[t?.hue ?? "slate"];
  const icon = (t?.icon ?? "apps") as React.ComponentProps<typeof Icon>["name"];
  const dark = c.scheme === "dark";
  // Every tool header is the same navy panel; the tool's family color shows only on its edge and icon.
  return (
    <View style={[{ borderRadius: 14, overflow: "hidden" }, dark ? { borderWidth: 1, borderColor: c.border } : null]}>
      <LinearGradient colors={["#172741", "#111D31"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18, minHeight: 104, justifyContent: "center" }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: dark ? hue.ink : c.hues[t?.hue ?? "slate"].solid[0] }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 50, height: 50, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={25} color={dark ? hue.ink : "#DCE6F3"} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text condensed style={{ color: "#FFFFFF", fontSize: 28, lineHeight: 31, fontWeight: "700" }} accessibilityRole="header" numberOfLines={2}>{title ?? t?.title ?? id}</Text>
            <Text style={{ color: "#B5C2D3", fontSize: 14, lineHeight: 19 }} numberOfLines={2}>{sub ?? t?.sub ?? ""}</Text>
          </View>
          {stat !== undefined ? (
            <View style={{ alignItems: "center", minWidth: 56, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.06)" }}>
              <Text condensed style={{ color: "#FFFFFF", fontSize: 24, lineHeight: 26, fontWeight: "700" }}>{stat}</Text>
              {statLabel ? <Text style={{ color: "#B5C2D3", fontSize: 11.5, fontWeight: "600" }}>{statLabel}</Text> : null}
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </View>
  );
}
