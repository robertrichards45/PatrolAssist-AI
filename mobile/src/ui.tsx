import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TextInputProps, useWindowDimensions, View } from "react-native";
import { usePalette } from "./theme";

export type IconName = keyof typeof Ionicons.glyphMap;
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const c = usePalette();
  return <Ionicons name={name} size={size} color={color ?? c.text} />;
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
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ padding: 16, gap: 12, paddingBottom: 48 }, center]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : <View style={[{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }, center]}>{children}</View>;
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>{body}</KeyboardAvoidingView>;
}

export function H({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", marginTop: 4 }}>{children}</Text>;
}

export function P({ children, muted, small }: { children: ReactNode; muted?: boolean; small?: boolean }) {
  const c = usePalette();
  return <Text style={{ color: muted ? c.muted : c.text, fontSize: small ? 13 : 15, lineHeight: small ? 18 : 21 }}>{children}</Text>;
}

export function Card({ title, body, badge, children, onPress, tone, icon }: { title?: string; body?: string; badge?: string; children?: ReactNode; onPress?: () => void; tone?: "warn" | "accent" | "success" | "danger"; icon?: IconName }) {
  const c = usePalette();
  const toneColor = tone === "warn" ? c.gold : tone === "accent" ? c.accent : tone === "success" ? c.success : tone === "danger" ? c.danger : undefined;
  const inner = (
    <View style={{ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 8, overflow: "hidden",
      shadowColor: c.shadow, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
      {toneColor ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: toneColor }} /> : null}
      {title || badge ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 }}>
            {icon ? <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: toneColor ? toneColor + "29" : c.accentSoft }}><Icon name={icon} size={18} color={toneColor ?? c.accent} /></View> : null}
            {title ? <Text style={{ color: c.text, fontSize: 17, fontWeight: "700", flexShrink: 1 }}>{title}</Text> : null}
          </View>
          {badge ? <Badge text={badge} color={toneColor ?? c.gold} /> : null}
        </View>
      ) : null}
      {body ? <Text style={{ color: c.muted, fontSize: 14.5, lineHeight: 21 }}>{body}</Text> : null}
      {children}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>{inner}</Pressable> : inner;
}

export function Badge({ text, color }: { text: string; color?: string }) {
  const c = usePalette();
  const col = color ?? c.gold;
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: col + "26", borderWidth: 1, borderColor: col + "55" }}>
      <Text style={{ color: col, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.3 }}>{text}</Text>
    </View>
  );
}

/** Gradient header used at the top of Home and major screens. */
export function Hero({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <LinearGradient colors={[c.bgTop, c.bg]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
      style={{ borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: c.border }}>
      {children}
    </LinearGradient>
  );
}

/** Square-ish tool tile with a colored icon. */
export function Tile({ title, sub, icon, color, onPress, badge }: { title: string; sub?: string; icon: IconName; color: string; onPress: () => void; badge?: string }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: 150, minHeight: 112, backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 14, gap: 8,
        opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }], shadowColor: c.shadow, shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 })}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: color + "26" }}>
          <Icon name={icon} size={22} color={color} />
        </View>
        {badge ? <Badge text={badge} color={color} /> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 15.5, fontWeight: "700" }} numberOfLines={1}>{title}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 17 }} numberOfLines={2}>{sub}</Text> : null}
    </Pressable>
  );
}

export function Grid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{children}</View>;
}

/** Small uppercase section label. */
export function Section({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: "800", letterSpacing: 1.1, textTransform: "uppercase", marginTop: 8 }}>{children}</Text>;
}

export function Button({ label, onPress, kind = "primary", disabled, small, icon }: { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; small?: boolean; icon?: IconName }) {
  const c = usePalette();
  const bg = disabled ? c.border : kind === "primary" ? c.accent : kind === "danger" ? c.danger : "transparent";
  const fg = kind === "ghost" ? c.text : "#fff";
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => ({ minHeight: small ? 40 : 52, paddingHorizontal: small ? 14 : 18, borderRadius: 14, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8,
        backgroundColor: bg, borderWidth: kind === "ghost" ? 1 : 0, borderColor: c.border, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 15 : 16.5, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <View style={{ flexDirection: "row", gap: 8, flexWrap: wrap ? "wrap" : "nowrap", alignItems: "center" }}>{children}</View>;
}

export function Field(props: TextInputProps & { label: string; hint?: string }) {
  const c = usePalette();
  const { label, hint, style, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.muted, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      <TextInput placeholderTextColor={c.muted} accessibilityLabel={label}
        style={[{ backgroundColor: c.card, color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 12, padding: 13, fontSize: 16, minHeight: rest.multiline ? 96 : 48, textAlignVertical: rest.multiline ? "top" : "center" }, style]} {...rest} />
      {hint ? <Text style={{ color: c.muted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T | null; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: "center", borderRadius: 18, borderWidth: 1, borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : c.card }}>
            <Text style={{ color: on ? "#fff" : c.text, fontSize: 14 }}>{labels?.[o] ?? o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Item({ title, sub, right, onPress, onLongPress, icon, color }: { title: string; sub?: string; right?: string; onPress?: () => void; onLongPress?: () => void; icon?: IconName; color?: string }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.8 : 1 })}>
      {icon ? <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: (color ?? c.accent) + "26" }}><Icon name={icon} size={19} color={color ?? c.accent} /></View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }}>{title}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right ? <Badge text={right} color={c.accent} /> : onPress ? <Icon name="chevron-forward" size={18} color={c.muted} /> : null}
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  const c = usePalette();
  return <Text style={{ color: c.muted, textAlign: "center", paddingVertical: 24 }}>{text}</Text>;
}

/** Labelled bar 0..100, used for scores and mastery. */
export function Bar({ label, value }: { label: string; value: number }) {
  const c = usePalette();
  const color = value >= 80 ? "#22A06B" : value >= 60 ? c.warn : "#E5484D";
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.text, fontSize: 14 }}>{label}</Text>
        <Text style={{ color: c.muted, fontSize: 14 }}>{value}</Text>
      </View>
      <View style={{ height: 8, backgroundColor: c.border, borderRadius: 4 }}>
        <View style={{ height: 8, width: `${Math.max(2, Math.min(100, value))}%`, backgroundColor: color, borderRadius: 4 }} />
      </View>
    </View>
  );
}

/**
 * Two independently scrolling panes split exactly at the middle of the screen, with a
 * 32-pt gutter so no text or button ever sits on a foldable's hinge/crease.
 * On narrow screens it falls back to one scrolling column (left, then right).
 */
export function TwoPane({ left, right }: { left: ReactNode; right: ReactNode }) {
  const c = usePalette();
  const { wide } = useLayout();
  if (!wide) return <Screen>{left}{right}</Screen>;
  const pane = { flex: 1, backgroundColor: c.bg } as const;
  const inner = { padding: 16, gap: 12, paddingBottom: 48 } as const;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        <ScrollView style={pane} contentContainerStyle={inner} keyboardShouldPersistTaps="handled">{left}</ScrollView>
        <View style={{ width: 32, alignItems: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginVertical: 16 }} />
        </View>
        <ScrollView style={pane} contentContainerStyle={inner} keyboardShouldPersistTaps="handled">{right}</ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
