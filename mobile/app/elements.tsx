import { router, Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import type { ElementCheck, ElementStatus } from "../src/core/agentCore";
import { useStored } from "../src/store";
import { usePalette } from "../src/theme";
import { Badge, Button, Card, Empty, Icon, IconName, P, Screen, Text, useLayout } from "../src/ui";

/**
 * Elements checklist: one offense (or two side by side) broken into its required elements. Every element quotes
 * the official text; the phone checked each quote word for word before showing it. Potential offense only.
 */
const LOOK: Record<ElementStatus, { icon: IconName; label: string; tone: "success" | "warn" | "danger" | undefined }> = {
  met: { icon: "checkmark-circle", label: "Facts given", tone: "success" },
  not_shown: { icon: "ellipse-outline", label: "Not shown yet", tone: "warn" },
  unclear: { icon: "help-circle-outline", label: "Unclear", tone: "warn" },
  contradicted: { icon: "close-circle", label: "Facts point against", tone: "danger" },
};

function Check({ c }: { c: ElementCheck }) {
  const p = usePalette();
  const color = (s: ElementStatus) => (s === "met" ? p.success : s === "contradicted" ? p.danger : p.accentText);
  const met = c.elements.filter((e) => e.status === "met").length;
  return (
    <View style={{ gap: 12, flex: 1 }}>
      <Card>
        <Text condensed style={{ color: p.accentText, fontSize: 15, fontWeight: "700", letterSpacing: 0.4 }}>{c.citation}</Text>
        <Text style={{ color: p.text, fontSize: 18, fontWeight: "600", lineHeight: 23 }} accessibilityRole="header">{c.title}</Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Badge text={`${met} of ${c.elements.length} elements covered`} tone={met === c.elements.length ? "success" : "warn"} />
          <Badge text="Potential offense" />
        </View>
      </Card>
      {c.elements.map((e, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12, backgroundColor: p.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: p.border, borderLeftWidth: 3, borderLeftColor: color(e.status) }}
          accessible accessibilityLabel={`Element ${i + 1}: ${e.element}. ${LOOK[e.status].label}. ${e.facts}`}>
          <Icon name={LOOK[e.status].icon} size={22} color={color(e.status)} />
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ color: p.text, fontSize: 16, fontWeight: "600" }}>{e.element}</Text>
            <Text style={{ color: color(e.status), fontSize: 13, fontWeight: "600" }}>{LOOK[e.status].label}</Text>
            {e.facts ? <Text style={{ color: p.text, fontSize: 14.5, lineHeight: 20 }}>{e.facts}</Text> : null}
            <Text style={{ color: p.muted, fontSize: 13.5, lineHeight: 19, fontStyle: "italic" }}>Statute: “{e.quote}”</Text>
          </View>
        </View>
      ))}
      {c.missing.length ? (
        <Card title="Facts still to get" icon="list-outline">
          {c.missing.map((m, i) => <Text key={i} style={{ color: p.text, fontSize: 15, lineHeight: 21 }}>•  {m}</Text>)}
        </Card>
      ) : null}
      {c.exceptions.length ? (
        <Card title="Exceptions and defenses in the text" icon="alert-circle-outline">
          {c.exceptions.map((x, i) => (
            <View key={i} style={{ gap: 3 }}>
              <Text style={{ color: p.text, fontSize: 15, lineHeight: 21 }}>{x.text}</Text>
              <Text style={{ color: p.muted, fontSize: 13.5, fontStyle: "italic" }}>“{x.quote}”</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {c.rejected.length ? <P muted small>{`Not shown because the quote wasn't found word for word in the official text: ${c.rejected.join("; ")}.`}</P> : null}
      <Button kind="ghost" icon="document-text-outline" label="Read the full official text" onPress={() => router.push({ pathname: "/law", params: { cite: c.key } })} />
    </View>
  );
}

export default function Elements() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const [checks, , loaded] = useStored<ElementCheck[]>("element_checks", []);
  const { wide } = useLayout();
  const want = (ids ?? "").split(",").filter(Boolean);
  const shown = want.length ? want.map((id) => checks.find((c) => c.id === id)).filter((c): c is ElementCheck => !!c) : checks.slice(0, 1);
  const compare = shown.length > 1;
  return (
    <Screen>
      <Stack.Screen options={{ title: compare ? "Compare elements" : "Elements" }} />
      {!loaded ? null : shown.length === 0 ? (
        <Empty icon="list-outline" title="No checklist yet" text="Ask the Assistant what an offense requires, or to compare two offenses. The checklist appears here." />
      ) : (
        <>
          <P muted small>Each element quotes the official text, checked word for word on this phone. These are potential offenses to consider, not probable cause or a charging decision. Your agency policy and legal advisor have the final word.</P>
          <View style={{ flexDirection: compare && wide ? "row" : "column", gap: compare && wide ? 16 : 24, alignItems: "flex-start" }}>
            {shown.map((c) => <Check key={c.id} c={c} />)}
          </View>
        </>
      )}
    </Screen>
  );
}
