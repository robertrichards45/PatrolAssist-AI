import { router, Stack } from "expo-router";
import { useSettings } from "../../src/context";
import { CardState, isDue, Mastery } from "../../src/core/learning";
import { CARDS } from "../../src/core/lessons";
import { COMPETENCIES, recommend, SCENARIOS } from "../../src/core/scenarios";
import { K, useStored } from "../../src/store";
import { Bar, Button, Card, Chips, H, Item, P, Screen } from "../../src/ui";

export default function Training() {
  const [settings, setSettings] = useSettings();
  const [mastery] = useStored<Mastery>(K.mastery, {});
  const [recent] = useStored<string[]>(K.recentScenarios, []);
  const [cards] = useStored<Record<string, CardState>>(K.cards, {});
  const due = CARDS.filter((c) => !cards[c.id] || isDue(cards[c.id])).length;
  const next = recommend(mastery, recent, settings.trainingLevel);
  const levelLabels = { "1": "Recruit", "2": "Officer", "3": "FTO / supervisor" } as const;

  return (
    <Screen>
      <Stack.Screen options={{ title: "Training" }} />
      <Card icon="flash" title="Recommended next" body={`${next.title}: ${next.summary}`} badge={`Builds ${next.competencies.slice(0, 2).join(", ")}`} tone="accent">
        <Button label="Start scenario" onPress={() => router.push({ pathname: "/training/[id]", params: { id: next.id } })} />
      </Card>
      <Card icon="layers" title={`Lesson review: ${due} card${due === 1 ? "" : "s"} due`} body="Short cards on Supreme Court decisions and report writing. Cards you miss come back sooner; cards you know come back later.">
        <Button kind="ghost" label="Review now" onPress={() => router.push("/training/lessons")} />
      </Card>
      <H>Your progress</H>
      <P muted small>Scores update after each scenario. Training is aimed at your weakest areas.</P>
      {COMPETENCIES.map((c) => <Bar key={c} label={`${c}${mastery[c] ? "" : " (not practiced)"}`} value={mastery[c]?.score ?? 0} />)}
      <H>Difficulty</H>
      <Chips options={["1", "2", "3"] as const} value={String(settings.trainingLevel) as "1" | "2" | "3"} onChange={(v) => setSettings({ trainingLevel: Number(v) as 1 | 2 | 3 })} labels={levelLabels} />
      <H>All scenarios</H>
      {SCENARIOS.filter((s) => s.difficulty <= settings.trainingLevel).map((s) => (
        <Item key={s.id} title={s.title} sub={s.summary} right={"★".repeat(s.difficulty)} onPress={() => router.push({ pathname: "/training/[id]", params: { id: s.id } })} />
      ))}
      <P muted small>Scenarios are fictional. Completing them is not official certification or accreditation.</P>
    </Screen>
  );
}
