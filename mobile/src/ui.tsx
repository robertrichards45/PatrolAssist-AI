import { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TextInputProps, View } from "react-native";
import { usePalette } from "./theme";

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const c = usePalette();
  const body = scroll ? (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}>{children}</View>;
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

export function Card({ title, body, badge, children, onPress, tone }: { title?: string; body?: string; badge?: string; children?: ReactNode; onPress?: () => void; tone?: "warn" | "accent" }) {
  const c = usePalette();
  const border = tone === "warn" ? c.warn : tone === "accent" ? c.accent : c.border;
  const inner = (
    <View style={{ backgroundColor: c.card, borderColor: border, borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 }}>
      {title || badge ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          {title ? <Text style={{ color: c.text, fontSize: 17, fontWeight: "600", flexShrink: 1 }}>{title}</Text> : <View />}
          {badge ? <Text style={{ color: c.warn, fontSize: 12, fontWeight: "700" }}>{badge}</Text> : null}
        </View>
      ) : null}
      {body ? <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{body}</Text> : null}
      {children}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{inner}</Pressable> : inner;
}

export function Button({ label, onPress, kind = "primary", disabled, small }: { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; small?: boolean }) {
  const c = usePalette();
  const bg = disabled ? c.border : kind === "primary" ? c.accent : kind === "danger" ? "#C2410C" : "transparent";
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => ({ minHeight: small ? 40 : 50, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: kind === "ghost" ? 1 : 0, borderColor: c.border, opacity: pressed ? 0.75 : 1 })}>
      <Text style={{ color: kind === "ghost" ? c.text : "#fff", fontSize: small ? 15 : 16, fontWeight: "600" }}>{label}</Text>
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
        style={[{ backgroundColor: c.card, color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16, minHeight: rest.multiline ? 90 : 46, textAlignVertical: rest.multiline ? "top" : "center" }, style]} {...rest} />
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

export function Item({ title, sub, right, onPress, onLongPress }: { title: string; sub?: string; right?: string; onPress?: () => void; onLongPress?: () => void }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }}>{title}</Text>
        {sub ? <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right ? <Text style={{ color: c.accent, fontSize: 13, fontWeight: "600" }}>{right}</Text> : null}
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
