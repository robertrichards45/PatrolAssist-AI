import { LinearGradient } from "expo-linear-gradient";
import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Easing, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, G, Path, Pattern, RadialGradient, Rect, Stop, LinearGradient as SvgLinear } from "react-native-svg";
import { elapsed, onDuty, Shift } from "./core/shift";
import { HueKey, RADIUS, usePalette } from "./theme";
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
export function NightScene({ height = 160, children }: { height?: number; children?: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ height, backgroundColor: c.scheme === "dark" ? c.bgTop : "#141D2B", borderBottomWidth: 1, borderBottomColor: c.border, overflow: "hidden" }}>
      {children}
    </View>
  );
}

/** Restrained geometric shield monogram for PatrolAssist. */
export function BadgeEmblem({ size = 48 }: { size?: number }) {
  const c = usePalette();
  return (
    <View style={{ width: size, height: size, borderRadius: RADIUS.panel, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accent, alignItems: "center", justifyContent: "center" }}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon name="shield-checkmark-outline" size={Math.round(size * 0.52)} color={c.accentText} />
    </View>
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
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  const status = on ? "On duty" : "Off duty";
  const clock = on ? elapsed(shift, now) : "00:00:00";
  return (
    <View style={{ borderRadius: RADIUS.panel, overflow: "hidden", borderWidth: 1, borderColor: dark ? "#2C3E58" : c.border, shadowColor: "#000", shadowOpacity: dark ? 0.35 : 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
      <LinearGradient colors={dark ? ["#182742", "#111D30"] : ["#FFFFFF", "#F8FAFC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 14, gap: 12 }}>
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: 2, backgroundColor: on ? c.success : c.accent }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? c.success : c.faint }} />
          <Text style={{ color: on ? c.success : c.muted, fontSize: 12, fontWeight: "700", letterSpacing: 1 }}>{status.toUpperCase()}</Text>
          {callSign ? <Text style={{ color: c.muted, fontSize: 12, fontWeight: "600", flexShrink: 1 }} numberOfLines={1}>· {callSign.toUpperCase()}</Text> : null}
          <View style={{ flex: 1 }} />
          <Text condensed style={{ color: c.text, fontSize: 23, fontWeight: "700", fontVariant: ["tabular-nums"], opacity: on ? 1 : 0.55 }}
            accessibilityLabel={on ? `Shift time ${clock}` : "Off duty"}>{clock}</Text>
          <Pressable onPress={() => { tap(); (on ? onEnd : onStart)(); }} accessibilityRole="button" accessibilityLabel={on ? "End shift" : "Start shift"} hitSlop={8}
            style={({ pressed }) => ({ borderRadius: RADIUS.control, overflow: "hidden", opacity: pressed ? 0.85 : 1 })}>
            {on ? (
              <View style={{ paddingVertical: 7, paddingHorizontal: 12, backgroundColor: c.cardAlt, borderWidth: 1, borderColor: c.border, borderRadius: RADIUS.control }}>
                <Text style={{ color: c.text, fontSize: 13, fontWeight: "700" }}>End shift</Text>
              </View>
            ) : (
              <LinearGradient colors={[c.accent, c.accent2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 7, paddingHorizontal: 12 }}>
                <Text style={{ color: c.onAccent, fontSize: 13, fontWeight: "700" }}>Start shift</Text>
              </LinearGradient>
            )}
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: 10, justifyContent: "space-between" }}>
          {([["Reports", String(reports), c.accentText], ["Lookups", String(shift.lookups), c.gold], ["Mastery", `${mastery}%`, c.success]] as const).map(([lbl, val, col]) => (
            <View key={lbl} style={{ flex: 1 }}>
              <Text condensed style={{ color: col, fontSize: 19, fontWeight: "700" }}>{val}</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{lbl}</Text>
            </View>
          ))}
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
  const c = usePalette();
  const dark = c.scheme === "dark";
  const toneColor = statusTone === "danger" ? c.danger : statusTone === "warn" ? c.warn : c.success;
  const toneBg = statusTone === "danger" ? c.dangerSoft : statusTone === "warn" ? c.goldSoft : c.successSoft;
  return (
    <View style={{ borderRadius: RADIUS.panel, overflow: "hidden", borderWidth: 1, borderColor: dark ? "#2C3E58" : c.border }}>
      <LinearGradient colors={dark ? ["#16243B", "#0F192B"] : ["#FFFFFF", "#F8FAFC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18 }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: c.accent }} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: toneBg, borderRadius: RADIUS.plate, paddingHorizontal: 8, paddingVertical: 3 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: toneColor }} />
            <Text style={{ color: toneColor, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.5 }}>{status.toUpperCase()}</Text>
          </View>
          <View style={{ backgroundColor: c.cardAlt, borderRadius: RADIUS.plate, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.5 }}>{place.toUpperCase()}</Text>
          </View>
        </View>
        <Text condensed selectable style={{ color: c.text, fontSize: title.length > 40 ? 26 : 32, lineHeight: title.length > 40 ? 30 : 36, fontWeight: "700", marginTop: 12 }} accessibilityRole="header">{title}</Text>
        <Text condensed selectable style={{ color: c.accentText, fontSize: 19, fontWeight: "600", letterSpacing: 0.3, marginTop: 4 }}>{citation}</Text>
        {effective ? <Text style={{ color: c.muted, fontSize: 13, marginTop: 6 }}>Effective {effective}</Text> : null}
      </LinearGradient>
    </View>
  );
}

/** Restrained flat action button for secondary legal actions. */
export function MiniAction({ label, icon, hue, onPress }: { label: string; icon: React.ComponentProps<typeof Icon>["name"]; hue: HueKey; onPress: () => void }) {
  const c = usePalette();
  const h = c.hues[hue];
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1, minHeight: 58, borderRadius: RADIUS.control, padding: 12, flexDirection: "row", alignItems: "center", gap: 10,
        backgroundColor: pressed ? c.cardAlt : c.card, borderWidth: 1, borderColor: c.border,
      })}>
      <View style={{ width: 32, height: 32, borderRadius: RADIUS.plate, backgroundColor: h.soft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={17} color={h.ink} />
      </View>
      <Text style={{ color: c.text, fontSize: 13.5, fontWeight: "600", flex: 1 }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** Clean enterprise header for tool screens. */
export function ToolHero({ id, title, sub, stat, statLabel }: { id: string; title?: string; sub?: string; stat?: string | number; statLabel?: string }) {
  const c = usePalette();
  const dark = c.scheme === "dark";
  const t = toolById(id);
  const hue = c.hues[t?.hue ?? "slate"];
  const icon = (t?.icon ?? "apps") as React.ComponentProps<typeof Icon>["name"];
  return (
    <View style={{ borderRadius: RADIUS.panel, overflow: "hidden", borderWidth: 1, borderColor: dark ? "#2C3E58" : c.border }}>
      <LinearGradient colors={dark ? ["#16243B", "#0F192B"] : ["#FFFFFF", "#F8FAFC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16 }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: hue.ink }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: RADIUS.control, backgroundColor: hue.soft, borderWidth: 1, borderColor: hue.ink, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={22} color={hue.ink} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text condensed style={{ color: c.text, fontSize: 24, lineHeight: 28, fontWeight: "700" }} accessibilityRole="header" numberOfLines={2}>{title ?? t?.title ?? id}</Text>
            <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>{sub ?? t?.sub ?? ""}</Text>
          </View>
          {stat !== undefined ? (
            <View style={{ alignItems: "center", minWidth: 52, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.control, backgroundColor: c.cardAlt, borderWidth: 1, borderColor: c.border }}>
              <Text condensed style={{ color: c.text, fontSize: 20, lineHeight: 22, fontWeight: "700" }}>{stat}</Text>
              {statLabel ? <Text style={{ color: c.muted, fontSize: 11, fontWeight: "600" }}>{statLabel}</Text> : null}
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </View>
  );
}
