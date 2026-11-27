import { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { usePalette } from "./theme";

export function Screen({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      {children}
    </ScrollView>
  );
}

export function Card({ title, body, badge }: { title: string; body?: string; badge?: string }) {
  const c = usePalette();
  return (
    <View style={{ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: "600", flexShrink: 1 }}>{title}</Text>
        {badge ? <Text style={{ color: c.warn, fontSize: 12, fontWeight: "600" }}>{badge}</Text> : null}
      </View>
      {body ? <Text style={{ color: c.muted, fontSize: 14, marginTop: 6, lineHeight: 20 }}>{body}</Text> : null}
    </View>
  );
}

/** Non-interactive card for modules not built yet — nothing on screen pretends to work. */
export function Planned({ title, body, phase }: { title: string; body: string; phase: string }) {
  return <Card title={title} body={body} badge={`In development · ${phase}`} />;
}
