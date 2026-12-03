import { Stack } from "expo-router";
import { ToolHero } from "../../src/premium";
import { useMemo, useState } from "react";
import { recordActivity } from "../../src/activity";
import { CardState, isDue, newCard, review } from "../../src/core/learning";
import { CARDS, DECKS } from "../../src/core/lessons";
import { K, useStored } from "../../src/store";
import { LinearGradient } from "expo-linear-gradient";
import { usePalette } from "../../src/theme";
import { Button, Card, Chips, Empty, Glyph, P, Row, Screen, Text } from "../../src/ui";
import { View } from "react-native";

export default function Lessons() {
  const [states, setStates] = useStored<Record<string, CardState>>(K.cards, {});
  const [deck, setDeck] = useState<(typeof DECKS)[number] | "All">("All");
  const [shown, setShown] = useState(false);
  const queue = useMemo(() => CARDS.filter((c) => (deck === "All" || c.deck === deck) && (!states[c.id] || isDue(states[c.id]))), [states, deck]);
  const card = queue[0];
  const c = usePalette();

  function grade(g: 0 | 1 | 2 | 3) {
    setStates({ ...states, [card.id]: review(states[card.id] ?? newCard(), g) });
    setShown(false);
    void recordActivity("training:card");
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="training" title="Lessons" sub="Short lessons, each with a quick check" />
      <Chips scroll options={["All", ...DECKS] as const} value={deck} onChange={(d) => { setDeck(d); setShown(false); }} />

      {!card ? <Empty text="All caught up. New reviews appear as cards come due." /> : (
        <>
          {/* A study card: deck tag, the question large, and a progress count. */}
          <View style={{ borderRadius: 26, shadowColor: c.hues.violet.solid[1], shadowOpacity: c.scheme === "dark" ? 0.45 : 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
            <LinearGradient colors={c.scheme === "dark" ? ["#2A2160", "#1B1840", "#121A2E"] : ["#FFFFFF", "#F6F3FF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={{ borderRadius: 26, padding: 22, minHeight: 220, justifyContent: "space-between", borderWidth: 1, borderColor: c.scheme === "dark" ? "rgba(167,139,250,0.25)" : "#E9E2FF" }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Glyph icon="school" hue="violet" size={32} />
                  <Text style={{ color: c.hues.violet.ink, fontSize: 13, fontWeight: "700", letterSpacing: 0.5 }}>{card.deck.toUpperCase()}</Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 13, fontWeight: "600" }}>{queue.length} due</Text>
              </View>
              <Text style={{ color: c.text, fontSize: 21, lineHeight: 29, fontWeight: "600", marginTop: 18 }}>{card.front}</Text>
            </LinearGradient>
          </View>
          {shown ? (
            <>
              <Card tone="accent" title="Answer" body={`${card.back}${card.cite ? `\n\n${card.cite}` : ""}`} badge="Pending expert review" />
              <P muted small>How well did you know it?</P>
              <Row>
                {(["Forgot", "Hard", "Good", "Easy"] as const).map((l, i) => (
                  <View key={l} style={{ flex: 1 }}><Button small kind={i === 0 ? "danger" : i === 2 ? "primary" : "ghost"} label={l} onPress={() => grade(i as 0 | 1 | 2 | 3)} /></View>
                ))}
              </Row>
            </>
          ) : <Button label="Show answer" icon="eye-outline" onPress={() => setShown(true)} />}
          <P muted small>Summaries of federal law; your state may give more protection. Not legal advice.</P>
        </>
      )}
    </Screen>
  );
}
