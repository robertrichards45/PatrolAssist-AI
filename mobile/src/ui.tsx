import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { ReactNode, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text as RNText, TextInput, TextInputProps, TextProps, TextStyle,
  useWindowDimensions, View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { elevation, FONTS, HueKey, Palette, RADIUS, TYPE, usePalette } from "./theme";

export type IconName = keyof typeof Ionicons.glyphMap;
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const c = usePalette();
  // Icons are decoration next to a labelled control; hide the font glyph from VoiceOver/TalkBack.
  return <Ionicons name={name} size={size} color={color || c.text} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

/** Light tap feedback for actions (no-op where unsupported). */
export const tap = () => { void Haptics.selectionAsync().catch(() => undefined); };
/** Success feedback for a completed action (report final, statement signed). */
export const success = () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); };

/** True when the phone asks for reduced motion; animations are skipped then. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Fades and settles its children in once, on mount. Used for confirmations only. */
export function Arrive({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => { if (!reduced) Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 7, tension: 80 }).start(); }, [reduced, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }}>{children}</Animated.View>;
}

/**
 * Text with the app's typeface. Picks the Barlow family that matches fontWeight (custom
 * fonts don't synthesize bold on Android); `condensed` switches to Barlow Condensed for
 * titles, citations and numbers. Use this instead of react-native's Text everywhere.
 */
export function Text({ condensed, style, ...rest }: TextProps & { condensed?: boolean }) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  // Respect the phone's text size setting, capped so the largest accessibility sizes can't break layouts.
  const scale = { maxFontSizeMultiplier: rest.maxFontSizeMultiplier ?? 1.8 };
  if (flat.fontFamily) return <RNText {...scale} {...rest} style={style} />;
  const w = String(flat.fontWeight ?? "400");
  const heavy = w === "bold" || Number(w) >= 700;
  const semi = Number(w) === 600;
  const medium = Number(w) === 500;
  const fontFamily = condensed
    ? heavy ? FONTS.condBold : semi ? FONTS.condSemibold : FONTS.condMedium
    : heavy ? FONTS.bold : semi ? FONTS.semibold : medium ? FONTS.medium : FONTS.regular;
  return <RNText {...scale} {...rest} style={[style, { fontFamily, fontWeight: undefined }]} />;
}

/**
 * Screen-size awareness for foldables (iPhone Duo, Galaxy Z Fold), tablets and landscape.
 * "wide" = enough room for two panes (unfolded inner screen, iPad, landscape).
 * Updates live when the phone is folded/unfolded or rotated; screen state lives in
 * the screen components, so nothing is lost on a fold.
 */
export const WIDE_MIN = 600;
export const READ_MAX = 760; // comfortable reading width for single-column screens on big displays
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= WIDE_MIN, landscape: width > height };
}

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const c = usePalette();
  const { wide } = useLayout();
  const center = wide ? { width: "100%" as const, maxWidth: READ_MAX, alignSelf: "center" as const } : null;
  const body = scroll ? (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ padding: 16, gap: 12, paddingBottom: 120 }, center]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : <View style={[{ flex: 1, padding: 16, gap: 12 }, center]}>{children}</View>;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Glow />
      {body}
    </KeyboardAvoidingView>
  );
}

/** The soft wash of light at the top of every screen: blue and a hint of the light bar at night, none in daylight. */
export function Glow({ height = 380 }: { height?: number }) {
  const c = usePalette();
  if (c.scheme !== "dark") return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height }}>
      <LinearGradient colors={["rgba(36,72,130,0.55)", "rgba(36,72,130,0.22)", "rgba(36,72,130,0.06)", "rgba(10,16,25,0)"]} locations={[0, 0.35, 0.7, 1]} style={StyleSheet.absoluteFill} />
      {/* The light bar's red, as a soft radial bloom from the top-left corner: it fades out in every direction, so it never leaves an edge. */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glowRed" cx="0" cy="0" rx="0.75" ry="0.55" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor="#EF4444" stopOpacity={0.2} />
            <Stop offset="1" stopColor="#EF4444" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#glowRed)" />
      </Svg>
    </View>
  );
}

/** A glossy rounded icon in a tool family's color: the gradient chip on tiles and action cards. */
export function Glyph({ icon, hue = "slate", size = 44 }: { icon: IconName; hue?: HueKey; size?: number }) {
  const c = usePalette();
  const h = c.hues[hue];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, shadowColor: h.solid[1], shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 }}>
      <LinearGradient colors={h.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <LinearGradient colors={["rgba(255,255,255,0.38)", "rgba(255,255,255,0)"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: size / 2 }} />
        <Icon name={icon} size={size * 0.5} color={h.fg} />
      </LinearGradient>
    </View>
  );
}

/** A big full-color card for a primary action, with its icon large and faint in the corner. */
export function ActionCard({ title, sub, icon, hue, onPress }: { title: string; sub?: string; icon: IconName; hue: HueKey; onPress: () => void }) {
  const c = usePalette();
  const h = c.hues[hue];
  const reduced = useReducedMotion();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={sub ? `${title}. ${sub}` : title}
      style={({ pressed }) => ({ flex: 1, borderRadius: 24, transform: [{ scale: pressed && !reduced ? 0.97 : 1 }], shadowColor: h.solid[1], shadowOpacity: c.scheme === "dark" ? 0.5 : 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 6 })}>
      <LinearGradient colors={h.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 124, borderRadius: 24, padding: 16, overflow: "hidden", justifyContent: "space-between" }}>
        <LinearGradient colors={["rgba(255,255,255,0.32)", "rgba(255,255,255,0)"]} start={{ x: 0.1, y: 0 }} end={{ x: 0.5, y: 0.7 }} style={StyleSheet.absoluteFill} />
        <View style={{ position: "absolute", right: -16, bottom: -22, opacity: 0.2 }}><Icon name={icon} size={104} color={hue === "amber" ? "#5A2E00" : "#FFFFFF"} /></View>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.26)", alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={21} color={h.fg} />
        </View>
        <View style={{ marginTop: 16 }}>
          <Text style={{ color: h.fg, fontSize: 16.5, fontWeight: "700" }} numberOfLines={2}>{title}</Text>
          {sub ? <Text style={{ color: h.fg, opacity: 0.85, fontSize: 12.5, marginTop: 1 }} numberOfLines={1}>{sub}</Text> : null}
        </View>
      </LinearGradient>
    </Pressable>
  );
}

/** Section title inside a screen. */
export function H({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text condensed style={{ color: c.text, fontSize: TYPE.title, fontWeight: "600", marginTop: 6, letterSpacing: 0.2 }}>{children}</Text>;
}

export function P({ children, muted, small }: { children: ReactNode; muted?: boolean; small?: boolean }) {
  const c = usePalette();
  return <Text style={{ color: muted ? c.muted : c.text, fontSize: small ? TYPE.small : TYPE.body, lineHeight: small ? 20 : 23 }}>{children}</Text>;
}

type Tone = "warn" | "accent" | "success" | "danger";
const toneColor = (c: ReturnType<typeof usePalette>, tone?: Tone) =>
  tone === "warn" || tone === "accent" ? c.accentText : tone === "success" ? c.success : tone === "danger" ? c.danger : undefined;

/** A small status mark: colored dot + label. Status is shown by the dot, not by tinting the whole card. */
export function Status({ text, tone }: { text: string; tone?: Tone }) {
  const c = usePalette();
  const col = toneColor(c, tone) ?? c.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col }} />
      <Text style={{ color: col, fontSize: TYPE.caption, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

export function Card({ title, body, badge, children, onPress, tone, icon }: { title?: string; body?: string; badge?: string; children?: ReactNode; onPress?: () => void; tone?: Tone; icon?: IconName }) {
  const c = usePalette();
  const col = toneColor(c, tone);
  const inner = (pressed = false) => (
    <View style={[{ backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: RADIUS.panel, padding: 16, gap: 10 }, elevation(c), tone === "danger" ? { borderWidth: 1, borderColor: c.danger } : null]}>
      {title || badge ? (
        <View style={{ gap: 6 }}>
          {/* Long badges ("Builds Communication, Community relations") go on their own line so they never collide with the title. */}
          {badge && badge.length > 18 ? <Badge text={badge} tone={tone} /> : null}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            {icon ? <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: tone === "danger" ? c.dangerSoft : tone ? c.accentSoft : c.cardAlt }}><Icon name={icon} size={18} color={col ?? c.text} /></View> : null}
            {title ? <Text style={{ color: c.text, fontSize: 17, fontWeight: "600", flex: 1, lineHeight: 22, paddingTop: icon ? 5 : 0 }}>{title}</Text> : <View style={{ flex: 1 }} />}
            {badge && badge.length <= 18 ? <Badge text={badge} tone={tone} /> : onPress ? <Icon name="chevron-forward" size={18} color={c.faint} /> : null}
          </View>
        </View>
      ) : null}
      {body ? <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{body}</Text> : null}
      {children}
    </View>
  );
  return onPress ? <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}>{({ pressed }) => inner(pressed)}</Pressable> : inner();
}

/** Squared "plate" label, like a stamped tag. */
export function Badge({ text, color, tone }: { text: string; color?: string; tone?: Tone }) {
  const c = usePalette();
  const col = color || toneColor(c, tone) || c.muted;
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20, backgroundColor: c.scheme === "dark" ? "rgba(255,255,255,0.07)" : c.cardAlt }}>
      <Text style={{ color: col, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>{text}</Text>
    </View>
  );
}

/** Tool tile: a glossy color glyph for the tool's family, title, one line of purpose. */
export function Tile({ title, sub, icon, onPress, badge, hue = "slate" }: { title: string; sub?: string; icon: IconName; hue?: HueKey; onPress: () => void; badge?: string }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flex: 1, minHeight: 128, backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: RADIUS.panel, padding: 15, gap: 14, justifyContent: "space-between", transform: [{ scale: pressed && !reduced ? 0.98 : 1 }] }, elevation(c)]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <Glyph icon={icon} hue={hue} size={42} />
        {badge ? <Badge text={badge} tone="accent" /> : null}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: 13, lineHeight: 17 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Tile grid: columns from the screen width (2 on phones, up to 5 unfolded/tablet); a last odd tile keeps its width. */
export function Grid({ children }: { children: ReactNode }) {
  const { width } = useLayout();
  // Columns come from the grid's own width (pages are narrower than the window on iPad), not the screen's.
  const [box, setBox] = useState(Math.min(width, READ_MAX) - 32);
  // Larger text needs wider tiles: at the biggest accessibility sizes a phone shows one tile per row.
  const fontScale = Math.min(useWindowDimensions().fontScale || 1, 1.8);
  const cols = Math.max(fontScale >= 1.3 ? 1 : 2, Math.min(5, Math.floor((box + 12) / (165 * fontScale))));
  const items = Array.isArray(children) ? children.flat().filter(Boolean) : [children];
  return (
    <View onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (Math.abs(w - box) > 4) setBox(w); }} style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
      {items.map((ch, i) => <View key={i} style={{ width: `${100 / cols}%`, padding: 6 }}>{ch}</View>)}
    </View>
  );
}

/** Group heading in lists: sentence case, condensed, ink. */
export function Section({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text condensed style={{ color: c.text, fontSize: 18, fontWeight: "600", marginTop: 12, letterSpacing: 0.2 }}>{children}</Text>;
}

/** Large figure with a small label (counts, totals). */
export function Figure({ value, label }: { value: string; label: string }) {
  const c = usePalette();
  return (
    <View style={{ flex: 1, gap: 0 }}>
      <Text condensed style={{ color: c.text, fontSize: 28, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{value}</Text>
      <Text style={{ color: c.muted, fontSize: TYPE.caption }}>{label}</Text>
    </View>
  );
}

export function Button({ label, onPress, kind = "primary", disabled, small, icon }: { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; small?: boolean; icon?: IconName }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const fg = disabled ? c.faint : kind === "primary" ? c.onAccent : kind === "danger" ? "#FFFFFF" : c.text;
  const h = small ? 42 : 54;
  const content = (
    <>
      {icon ? <Icon name={icon} size={small ? 16 : 19} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 15 : 16.5, fontWeight: "700", flexShrink: 1, textAlign: "center" }}>{label}</Text>
    </>
  );
  const inner = { minHeight: h, paddingHorizontal: small ? 14 : 20, borderRadius: small ? 12 : 16, alignItems: "center" as const, justifyContent: "center" as const, flexDirection: "row" as const, gap: 8 };
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} accessibilityLabel={label}
      style={({ pressed }) => [{ maxWidth: "100%", borderRadius: small ? 12 : 16, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed && !reduced ? 0.98 : 1 }] },
        kind === "primary" && !disabled ? { shadowColor: c.accent2, shadowOpacity: c.scheme === "dark" ? 0.45 : 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 } : null]}>
      {kind === "primary" && !disabled ? (
        <LinearGradient colors={[c.hues.amber.solid[0], c.hues.amber.solid[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={inner}>
          <LinearGradient colors={["rgba(255,255,255,0.3)", "rgba(255,255,255,0)"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: h / 2, borderTopLeftRadius: 16, borderTopRightRadius: 16 }} />
          {content}
        </LinearGradient>
      ) : (
        <View style={[inner, { backgroundColor: disabled ? c.cardAlt : kind === "danger" ? c.danger : c.card }, kind === "ghost" && !disabled ? elevation(c) : null]}>{content}</View>
      )}
    </Pressable>
  );
}

export function Row({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <View style={{ flexDirection: "row", gap: 8, flexWrap: wrap ? "wrap" : "nowrap", alignItems: "center" }}>{children}</View>;
}

export function Field(props: TextInputProps & { label: string; hint?: string }) {
  const c = usePalette();
  const { label, hint, style, onFocus, onBlur, ...rest } = props;
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ color: focused ? c.accentText : c.muted, fontSize: TYPE.small, fontWeight: "600" }}>{label}</Text>
      <TextInput placeholderTextColor={c.faint} accessibilityLabel={label} selectionColor={c.accent}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[{ backgroundColor: c.cardAlt, color: c.text, borderColor: focused ? c.accent : "transparent", borderWidth: 1.5, borderRadius: RADIUS.control + 2,
          paddingHorizontal: 16, paddingVertical: 14, fontSize: TYPE.body, fontFamily: FONTS.regular, minHeight: rest.multiline ? 110 : 52, textAlignVertical: rest.multiline ? "top" : "center" }, style]} {...rest} />
      {hint ? <Text style={{ color: c.muted, fontSize: TYPE.caption, lineHeight: 17 }}>{hint}</Text> : null}
    </View>
  );
}

/** Segmented choices. Selected = ink plate; the rest are outlined. */
export function Chips<T extends string>({ options, value, onChange, labels, scroll }: { options: readonly T[]; value: T | null; onChange: (v: T) => void; labels?: Partial<Record<T, string>>; scroll?: boolean }) {
  const c = usePalette();
  const items = options.map((o) => {
    const on = o === value;
    return (
      <Pressable key={o} onPress={() => { tap(); onChange(o); }} accessibilityRole="radio" accessibilityState={{ selected: on }} hitSlop={{ top: 4, bottom: 4 }}
        style={{ paddingHorizontal: 15, minHeight: 38, maxWidth: scroll ? undefined : "100%", justifyContent: "center", borderRadius: 19, borderWidth: 1, borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : c.card }}>
        <Text style={{ color: on ? c.onAccent : c.text, fontSize: 14.5, fontWeight: on ? "700" : "500" }} numberOfLines={1}>{labels?.[o] ?? o}</Text>
      </Pressable>
    );
  });
  // A filter or category is one swipeable row, so it never turns into a wall of buttons.
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {items}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{items}</View>;
}

/** Segmented control for switching views (tabs inside a screen): one track, the chosen segment is an ink plate. */
export function Segmented<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  const c = usePalette();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: "row", backgroundColor: c.card, borderRadius: RADIUS.control + 2, padding: 4, gap: 4 }, elevation(c)]}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => { if (!on) { tap(); onChange(o); } }} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 38, borderRadius: RADIUS.control - 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, backgroundColor: on ? c.accent : "transparent" }}>
            <Text style={{ color: on ? c.onAccent : c.muted, fontSize: 14.5, fontWeight: "700" }} numberOfLines={1}>{labels?.[o] ?? o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Grouped list, like the inset lists in iOS Settings: one panel, rows divided by hairlines.
 * Use for choices and navigation instead of stacks of separate boxes.
 */
export function Group({ title, children, footer, inset = 56 }: { title?: string; children: ReactNode; footer?: string; inset?: number }) {
  const c = usePalette();
  const rows = (Array.isArray(children) ? children : [children]).flat().filter(Boolean) as ReactNode[];
  return (
    <View style={{ gap: 8 }}>
      {title ? <Text style={{ color: c.muted, fontSize: 13, fontWeight: "600", letterSpacing: 0.2, paddingHorizontal: 4 }}>{title}</Text> : null}
      <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel }, elevation(c)]}>
       <View style={{ borderRadius: RADIUS.panel, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <View key={i}>
            {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.hairline, marginLeft: inset }} /> : null}
            {r}
          </View>
        ))}
       </View>
      </View>
      {footer ? <Text style={{ color: c.faint, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 }}>{footer}</Text> : null}
    </View>
  );
}

const ROW_HUES: HueKey[] = ["blue", "violet", "green", "amber", "cyan", "rose"];
/** A steady color per icon, so the same kind of row always wears the same color across the app. */
export function hueFor(name: string): HueKey {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return ROW_HUES[h % ROW_HUES.length];
}

/** A row inside a Group: icon plate, title, optional detail and value, chevron when it opens something. */
export function GroupRow({ title, sub, value, icon, hue, onPress, onLongPress, toggle, onToggle, danger, selected, titleLines }: {
  title: string; sub?: string; titleLines?: number; value?: string; icon?: IconName; hue?: HueKey | "none"; onPress?: () => void; onLongPress?: () => void;
  toggle?: boolean; onToggle?: (v: boolean) => void; danger?: boolean; selected?: boolean;
}) {
  const c = usePalette();
  const body = (pressed: boolean) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: sub ? 11 : 13, minHeight: 52, backgroundColor: pressed ? c.cardAlt : "transparent" }}>
      {icon ? (
        <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: danger ? c.dangerSoft : hue === "none" ? c.cardAlt : c.hues[hue ?? hueFor(icon)].soft }}>
          <Icon name={icon} size={17} color={danger ? c.danger : hue === "none" ? c.text : c.hues[hue ?? hueFor(icon)].ink} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: danger ? c.danger : c.text, fontSize: TYPE.body, fontWeight: "500" }} numberOfLines={titleLines}>{title}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {value ? <Text style={{ color: c.muted, fontSize: 15, maxWidth: "45%" }} numberOfLines={1}>{value}</Text> : null}
      {onToggle ? <Switch value={!!toggle} onValueChange={(v) => { tap(); onToggle(v); }} trackColor={{ true: c.accent, false: c.border }} thumbColor="#FFFFFF" ios_backgroundColor={c.border} accessibilityLabel={title} {...({ activeTrackColor: c.accent, activeThumbColor: "#FFFFFF" } as object)} /> : null}
      {selected ? <Icon name="checkmark" size={20} color={c.accentText} /> : null}
      {onPress && !onToggle && !selected ? <Icon name="chevron-forward" size={17} color={c.faint} /> : null}
    </View>
  );
  if (!onPress && !onLongPress) return body(false);
  return (
    <Pressable onPress={onPress ? () => { tap(); onPress(); } : undefined} onLongPress={onLongPress ? () => { tap(); onLongPress(); } : undefined}
      accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={sub ? `${title}, ${sub}` : title}
      accessibilityActions={onLongPress ? [{ name: "longpress", label: "Remove" }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "longpress") onLongPress?.(); }}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

export function Item({ title, sub, right, onPress, onLongPress, icon }: { title: string; sub?: string; right?: string; onPress?: () => void; onLongPress?: () => void; icon?: IconName; color?: string }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress ? () => { tap(); onPress(); } : undefined} onLongPress={onLongPress} accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ ...elevation(c), backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: RADIUS.row, paddingHorizontal: 14, paddingVertical: 13, flexDirection: "row", alignItems: "center", gap: 12 })}>
      {icon ? <Icon name={icon} size={20} color={c.muted} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: TYPE.body, fontWeight: "600" }}>{title}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: TYPE.small, lineHeight: 19 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right ? <Badge text={right} tone="accent" /> : onPress ? <Icon name="chevron-forward" size={18} color={c.faint} /> : null}
    </Pressable>
  );
}

/**
 * Empty state: what this place is for and what to do next. `text` is the next step
 * ("Tap New diagram to sketch a scene"); `title` names what's missing.
 */
export function Empty({ text, title, icon, hue = "slate" }: { text: string; title?: string; icon?: IconName; hue?: HueKey }) {
  const c = usePalette();
  const h = c.hues[hue];
  return (
    <View style={[{ alignItems: "center", paddingVertical: 30, paddingHorizontal: 24, gap: 8, backgroundColor: c.card, borderRadius: RADIUS.panel }, elevation(c)]}>
      {icon ? (
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: h.soft, alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: h.solid[1], alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={26} color={h.fg} />
          </View>
        </View>
      ) : null}
      {title ? <Text style={{ color: c.text, fontSize: 17, fontWeight: "700", textAlign: "center" }}>{title}</Text> : null}
      <Text style={{ color: c.muted, textAlign: "center", fontSize: TYPE.small, lineHeight: 20, maxWidth: 320 }}>{text}</Text>
    </View>
  );
}

/** Labelled bar 0..100, used for scores and mastery. */
export function Bar({ label, value, empty }: { label: string; value: number; empty?: boolean }) {
  const c = usePalette();
  if (empty) {
    // Not attempted yet: a neutral track, not a red zero.
    return (
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ color: c.text, fontSize: TYPE.small }}>{label}</Text>
          <Text style={{ color: c.faint, fontSize: TYPE.caption }}>Not started</Text>
        </View>
        <View style={{ height: 6, backgroundColor: c.border, borderRadius: 3, opacity: 0.6 }} />
      </View>
    );
  }
  const color = value >= 80 ? c.success : value >= 60 ? c.accent : c.danger;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.text, fontSize: TYPE.small }}>{label}</Text>
        <Text condensed style={{ color: c.text, fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{value}</Text>
      </View>
      <View style={{ height: 6, backgroundColor: c.cardAlt, borderRadius: 3 }}>
        <View style={{ height: 6, width: `${Math.max(2, Math.min(100, value))}%`, backgroundColor: color, borderRadius: 3, shadowColor: color, shadowOpacity: c.scheme === "dark" ? 0.7 : 0, shadowRadius: 6 }} />
      </View>
    </View>
  );
}

/**
 * Two independently scrolling panes split exactly at the middle of the screen, with a
 * 32-pt gutter so no text or button ever sits on a foldable's hinge/crease.
 * On narrow screens it falls back to one scrolling column (left, then right).
 */
/** Side-by-side panes on wide screens. `leftShare` is the left pane's share of the width (default half). */
export function TwoPane({ left, right, leftShare = 0.5 }: { left: ReactNode; right: ReactNode; leftShare?: number }) {
  const c = usePalette();
  const { wide } = useLayout();
  if (!wide) return <Screen>{left}{right}</Screen>;
  const inner = { padding: 16, gap: 12, paddingBottom: 120 } as const;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Glow />
      <View style={{ flex: 1, flexDirection: "row" }}>
        <ScrollView style={{ flex: leftShare }} contentContainerStyle={inner} keyboardShouldPersistTaps="handled">{left}</ScrollView>
        <View style={{ width: 32, alignItems: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginVertical: 16 }} />
        </View>
        <ScrollView style={{ flex: 1 - leftShare }} contentContainerStyle={inner} keyboardShouldPersistTaps="handled">{right}</ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Navigation header styling shared by Stack and Tabs. */
export function useHeaderStyle() {
  const c = usePalette();
  return {
    headerStyle: { backgroundColor: c.headerBg },
    headerShadowVisible: false,
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: FONTS.condBold, fontSize: 23 },
    headerBackTitleStyle: { fontFamily: FONTS.regular },
  } as const;
}
