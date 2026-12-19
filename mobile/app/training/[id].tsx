import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { recordActivity } from "../../src/activity";
import { Mastery } from "../../src/core/learning";
import { choose, isFinished, RunState, Scenario, SCENARIOS, scoreRun, startRun } from "../../src/core/scenarios";
import { K, useStored } from "../../src/store";
import { elevation, RADIUS, usePalette } from "../../src/theme";
import { Arrive, Bar, Button, Card, Empty, Group, GroupRow, H, Icon, IconName, Screen, tap, Text, TwoPane, useLayout } from "../../src/ui";

type LogEntry = { scenario: string; at: string; results: Record<string, number> };
type Verdict = { label: string; icon: IconName; tone: "success" | "accent" | "danger" };

/** How a single decision went, from the points it moved: all gains, a mix, or a loss. */
function verdictFor(s: Scenario, choiceText: string): Verdict {
  const choice = Object.values(s.nodes).flatMap((n) => n.choices ?? []).find((c) => c.text === choiceText);
  const fx = Object.values(choice?.effects ?? {}) as number[];
  const sum = fx.reduce((a, b) => a + b, 0);
  if (fx.length && fx.every((v) => v > 0)) return { label: "Good call", icon: "checkmark-circle", tone: "success" };
  if (sum > 0) return { label: "Partly right", icon: "remove-circle", tone: "accent" };
  return { label: "Rethink that", icon: "close-circle", tone: "danger" };
}
const OUTCOME: Record<string, Verdict> = {
  end_good: { label: "Good outcome", icon: "checkmark-circle", tone: "success" },
  end_mixed: { label: "Mixed outcome", icon: "remove-circle", tone: "accent" },
  end_bad: { label: "Poor outcome", icon: "close-circle", tone: "danger" },
};

export default function ScenarioRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = SCENARIOS.find((x) => x.id === id);
  const c = usePalette();
  const [mastery, setMastery] = useStored<Mastery>(K.mastery, {});
  const [, setRecent] = useStored<string[]>(K.recentScenarios, []);
  const [, setLog] = useStored<LogEntry[]>(K.trainingLog, []);
  const [st, setSt] = useState<RunState | null>(s ? startRun(s) : null);
  const [results, setResults] = useState<Record<string, number> | null>(null);
  const { split: wide } = useLayout();
  if (!s || !st) return <Screen><Empty text="Scenario not found." /></Screen>;
  const node = s.nodes[st.nodeId];
  const last = st.log[st.log.length - 1];
  const done = isFinished(s, st);
  const toneCol = (t: Verdict["tone"]) => (t === "success" ? c.success : t === "danger" ? c.danger : c.accentText);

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

  const feedback = last ? (() => {
    const v = verdictFor(s, last.choice);
    return (
      <Arrive key={st.log.length}>
        <View style={{ backgroundColor: c.card, borderRadius: RADIUS.panel, borderLeftWidth: 3, borderLeftColor: toneCol(v.tone), padding: 16, gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name={v.icon} size={20} color={toneCol(v.tone)} />
            <Text condensed style={{ color: toneCol(v.tone), fontSize: 19, fontWeight: "600" }}>{v.label}</Text>
          </View>
          <Text style={{ color: c.text, fontSize: 15.5, lineHeight: 22 }}>{last.feedback}</Text>
          <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>You chose: {last.choice}</Text>
        </View>
      </Arrive>
    );
  })() : null;

  const outcome = done ? OUTCOME[st.nodeId] ?? OUTCOME.end_mixed : null;
  const scene = (
    <>
      <Stack.Screen options={{ title: s.title }} />
      {!wide && feedback}
      <View style={{ gap: 8, paddingTop: 4 }}>
        {outcome ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name={outcome.icon} size={18} color={toneCol(outcome.tone)} />
            <Text style={{ color: toneCol(outcome.tone), fontSize: 14, fontWeight: "600" }}>{outcome.label}</Text>
          </View>
        ) : <Text style={{ color: c.muted, fontSize: 14 }}>{st.log.length === 0 ? s.summary : `Decision ${st.log.length + 1}`}</Text>}
        <Text style={{ color: c.text, fontSize: 20, lineHeight: 29 }}>{node.text}</Text>
      </View>
      {node.choices?.length ? (
        <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel }, elevation(c)]}><View style={{ borderRadius: RADIUS.panel, overflow: "hidden" }}>
          <Text style={{ color: c.muted, fontSize: 13, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>What do you do?</Text>
          {node.choices.map((ch, i) => (
            <Pressable key={i} onPress={() => { tap(); pick(i); }} accessibilityRole="button" accessibilityLabel={`Choice ${String.fromCharCode(65 + i)}: ${ch.text}`}
              style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.hairline, backgroundColor: pressed ? c.cardAlt : "transparent" })}>
              <View style={{ width: 28, height: 28, borderRadius: RADIUS.plate, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center", marginTop: -2 }}>
                <Text condensed style={{ color: c.accentText, fontSize: 16, fontWeight: "600" }}>{String.fromCharCode(65 + i)}</Text>
              </View>
              <Text style={{ flex: 1, color: c.text, fontSize: 16, lineHeight: 23 }}>{ch.text}</Text>
            </Pressable>
          ))}
        </View></View>
      ) : null}
    </>
  );
  const review = (
    <>
      {wide && (feedback ?? <Card title="Feedback" body="Your FTO's feedback on each decision appears here." />)}
      {results && (
        <>
          <H>After-action review</H>
          {Object.entries(results).map(([k, v]) => <Bar key={k} label={k} value={v} />)}
          <Group title="Your decisions" inset={56}>
            {st.log.map((l, i) => { const v = verdictFor(s, l.choice); return <GroupRow key={i} icon={v.icon} hue={v.tone === "success" ? "green" : v.tone === "danger" ? "rose" : "amber"} title={l.choice} titleLines={4} sub={`${v.label}. ${l.feedback}`} />; })}
          </Group>
          <Button label="Try again" onPress={() => { setSt(startRun(s)); setResults(null); }} />
          <Button kind="ghost" label="Back to training" onPress={() => router.back()} />
        </>
      )}
    </>
  );
  // Unfolded / tablet: the call on the left, FTO feedback and after-action review on the right.
  return wide ? <TwoPane left={scene} right={review} /> : <Screen>{scene}{review}</Screen>;
}
