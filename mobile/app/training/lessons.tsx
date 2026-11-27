import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { recordActivity } from "../../src/activity";
import { CardState, isDue, newCard, review } from "../../src/core/learning";
import { CARDS, DECKS } from "../../src/core/lessons";
import { K, useStored } from "../../src/store";
import { Button, Card, Chips, Empty, P, Row, Screen } from "../../src/ui";
import { View } from "react-native";

export default function Lessons() {
  const [states, setStates] = useStored<Record<string, CardState>>(K.cards, {});
  const [deck, setDeck] = useState<(typeof DECKS)[number] | "All">("All");
  const [shown, setShown] = useState(false);
  const queue = useMemo(() => CARDS.filter((c) => (deck === "All" || c.deck === deck) && (!states[c.id] || isDue(states[c.id]))), [states, deck]);
  const card = queue[0];

  function grade(g: 0 | 1 | 2 | 3) {
    setStates({ ...states, [card.id]: review(states[card.id] ?? newCard(), g) });
    setShown(false);
    void recordActivity("training:card");
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Lessons" }} />
      <Chips options={["All", ...DECKS] as const} value={deck} onChange={(d) => { setDeck(d); setShown(false); }} />
      <P muted small>{queue.length} due. Educational summaries of federal law that applies nationwide — your state may give more protection. Not legal advice.</P>
      {!card ? <Empty text="All caught up. New reviews appear as cards come due." /> : (
        <>
          <Card title={card.deck} body={card.front} />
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
          ) : <Button label="Show answer" onPress={() => setShown(true)} />}
        </>
      )}
    </Screen>
  );
}
