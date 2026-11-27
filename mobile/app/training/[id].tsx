import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { recordActivity } from "../../src/activity";
import { Mastery } from "../../src/core/learning";
import { choose, isFinished, RunState, SCENARIOS, scoreRun, startRun } from "../../src/core/scenarios";
import { K, useStored } from "../../src/store";
import { Bar, Button, Card, Empty, H, Screen, TwoPane, useLayout } from "../../src/ui";

type LogEntry = { scenario: string; at: string; results: Record<string, number> };

export default function ScenarioRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = SCENARIOS.find((x) => x.id === id);
  const [mastery, setMastery] = useStored<Mastery>(K.mastery, {});
  const [, setRecent] = useStored<string[]>(K.recentScenarios, []);
  const [, setLog] = useStored<LogEntry[]>(K.trainingLog, []);
  const [st, setSt] = useState<RunState | null>(s ? startRun(s) : null);
  const [results, setResults] = useState<Record<string, number> | null>(null);
  const { wide } = useLayout();
  if (!s || !st) return <Screen><Empty text="Scenario not found." /></Screen>;
  const node = s.nodes[st.nodeId];
  const last = st.log[st.log.length - 1];

  function pick(i: number) {
    const next = choose(s!, st!, i);
    setSt(next);
    if (isFinished(s!, next)) {
      const { results: r, mastery: m } = scoreRun(s!, next, mastery);
      setMastery(m); setResults(r as Record<string, number>);
      setRecent((p) => [...p.slice(-9), s!.id]);
      setLog((p) => [{ scenario: s!.id, at: new Date().toISOString(), results: r as Record<string, number> }, ...p].slice(0, 200));
      void recordActivity("training:scenario");
    }
  }

  const scene = (
    <>
      <Stack.Screen options={{ title: s.title }} />
      {!wide && last && <Card title="Feedback" body={last.feedback} tone="accent" />}
      <Card title={isFinished(s, st) ? "Outcome" : "Situation"} body={node.text} />
      {node.choices?.map((c, i) => <Button key={i} kind="ghost" label={c.text} onPress={() => pick(i)} />)}
    </>
  );
  const review = (
    <>
      {wide && (last ? <Card title="Feedback" body={last.feedback} tone="accent" /> : <Card title="Feedback" body="Your FTO's feedback on each decision appears here." />)}
      {results && (
        <>
          <H>After-action review</H>
          {Object.entries(results).map(([k, v]) => <Bar key={k} label={k} value={v} />)}
          {st.log.map((l, i) => <Card key={i} title={`Decision ${i + 1}: ${l.choice}`} body={l.feedback} />)}
          <Button label="Try again" onPress={() => { setSt(startRun(s)); setResults(null); }} />
          <Button kind="ghost" label="Back to training" onPress={() => router.back()} />
        </>
      )}
    </>
  );
  // Unfolded / tablet: the call on the left, FTO feedback and after-action review on the right.
  return wide ? <TwoPane left={scene} right={review} /> : <Screen>{scene}{review}</Screen>;
}
