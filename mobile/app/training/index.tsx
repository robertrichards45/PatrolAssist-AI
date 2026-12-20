import { router, Stack } from "expo-router";
import { ToolHero } from "../../src/premium";
import { useSettings } from "../../src/context";
import { CardState, isDue, Mastery } from "../../src/core/learning";
import { CARDS } from "../../src/core/lessons";
import { LIVE_CALLS } from "../../src/core/liveCalls";
import { COMPETENCIES, recommend, SCENARIOS } from "../../src/core/scenarios";
import { K, useStored } from "../../src/store";
import { Bar, Button, Card, Chips, Group, GroupRow, H, P, Screen } from "../../src/ui";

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
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="training" />
      <Card icon="flash" title={next.title} body={`${next.summary}\n\nBuilds ${next.competencies.slice(0, 2).join(" and ").toLowerCase()}.`} badge="Next up" tone="accent">
        <Button label="Start scenario" onPress={() => router.push({ pathname: "/training/[id]", params: { id: next.id } })} />
      </Card>
      <Card icon="radio" title="Live Calls" body="Type or say what you'd do. The scene reacts: witnesses leave, drivers reach, consent gets withdrawn. You're graded like an FTO would." badge="New" tone="accent">
        <Group>
          {LIVE_CALLS.filter((l) => l.difficulty <= settings.trainingLevel).map((l) => (
            <GroupRow key={l.id} icon="radio-outline" title={l.title} sub={l.category} value={`L${l.difficulty}`} onPress={() => router.push({ pathname: "/training/live", params: { id: l.id } })} />
          ))}
        </Group>
      </Card>
      <Card icon="layers" title={`${due} lesson card${due === 1 ? "" : "s"} due`} body="Supreme Court decisions and report writing. Cards you miss come back sooner.">
        <Button kind="ghost" label="Review now" onPress={() => router.push("/training/lessons")} />
      </Card>
      <H>Your progress</H>
      {/* Seven empty bars on a new install look hollow; show scores once there are some. */}
      {COMPETENCIES.some((c) => mastery[c])
        ? COMPETENCIES.map((c) => <Bar key={c} label={c} value={mastery[c]?.score ?? 0} empty={!mastery[c]} />)
        : <P muted small>Your scores in seven areas, from communication to officer safety, appear after your first scenario. Training then aims at your weakest areas.</P>}
      <H>Difficulty</H>
      <Chips options={["1", "2", "3"] as const} value={String(settings.trainingLevel) as "1" | "2" | "3"} onChange={(v) => setSettings({ trainingLevel: Number(v) as 1 | 2 | 3 })} labels={levelLabels} />
      <H>All scenarios</H>
      <Group>
        {SCENARIOS.filter((s) => s.difficulty <= settings.trainingLevel).map((s) => (
          <GroupRow key={s.id} icon="play-circle-outline" title={s.title} sub={s.summary} value={`L${s.difficulty}`} onPress={() => router.push({ pathname: "/training/[id]", params: { id: s.id } })} />
        ))}
      </Group>
      <P muted small>Scenarios are fictional. Completing them is not official certification or accreditation.</P>
    </Screen>
  );
}
