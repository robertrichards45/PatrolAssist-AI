import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { recordActivity } from "../../src/activity";
import { Mastery, recordCompetency } from "../../src/core/learning";
import { answer, currentPrompt, debrief, Grade, LIVE_CALLS, LiveRun, riskLabel, startLive } from "../../src/core/liveCalls";
import { K, useStored } from "../../src/store";
import { RADIUS, usePalette } from "../../src/theme";
import { Arrive, Bar, Button, Card, Empty, Field, Group, GroupRow, H, Icon, P, Row, Screen, Status, success, tap, Text, TwoPane, useLayout } from "../../src/ui";

type Feedback = { grade: Grade; consequences: string[]; reveal: string | null; answered: string };

export default function LiveCallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = LIVE_CALLS.find((x) => x.id === id);
  const c = usePalette();
  const { split: wide } = useLayout();
  const [mastery, setMastery] = useStored<Mastery>(K.mastery, {});
  const [run, setRun] = useState<LiveRun | null>(call ? startLive(call) : null);
  const [draft, setDraft] = useState("");
  const [fb, setFb] = useState<Feedback | null>(null);
  if (!call || !run) return <Screen><Empty text="Call not found." /></Screen>;
  const cur = currentPrompt(call, run);
  const e = run.engine;
  const riskTone = e.risk >= 55 ? "danger" : e.risk >= 35 ? "warn" : "success";

  function submit() {
    if (!draft.trim() || !call || !run) return;
    tap();
    const r = answer(call, run, draft.trim());
    setRun(r.run); setFb({ grade: r.grade, consequences: r.consequences, reveal: r.reveal, answered: draft.trim() });
    if (r.grade.accepted) setDraft("");
    if (r.run.done) {
      success();
      const d = debrief(r.run);
      let m = mastery;
      for (const [comp, score] of Object.entries(d.scores)) m = recordCompetency(m, comp, score as number);
      setMastery(m);
      void recordActivity("training:live_call");
    }
  }

  const status = (
    <Card title="Scene status">
      <Row wrap>
        <Status text={`Risk: ${riskLabel(e.risk)}`} tone={riskTone} />
        <Status text={`Backup: ${e.backup}`} tone={e.backup === "on scene" ? "success" : undefined} />
        {e.subjectState !== "neutral" ? <Status text={`Subject: ${e.subjectState}`} /> : null}
        {e.complaintRisk ? <Status text="Complaint risk" tone="danger" /> : null}
        {e.forceReview ? <Status text="Use-of-force review" tone="warn" /> : null}
      </Row>
      {e.updates.length ? e.updates.slice(-4).map((u, i) => <P key={i} small muted>• {u}</P>) : <P small muted>{call.dispatch}</P>}
    </Card>
  );

  const feedback = fb ? (
    <Arrive key={run.turns.length}>
      <View style={{ backgroundColor: c.card, borderRadius: RADIUS.panel, borderLeftWidth: 3, borderLeftColor: fb.grade.accepted ? c.success : c.accentText, padding: 16, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name={fb.grade.accepted ? "checkmark-circle" : "alert-circle"} size={20} color={fb.grade.accepted ? c.success : c.accentText} />
          <Text condensed style={{ color: fb.grade.accepted ? c.success : c.accentText, fontSize: 19, fontWeight: "600" }}>
            {fb.grade.accepted ? "Covered" : `Not yet: ${fb.grade.met.length} of ${fb.grade.required} needed`}
          </Text>
        </View>
        {fb.grade.met.length ? <P small>You covered: {fb.grade.met.map((m) => m.label.toLowerCase()).join(", ")}.</P> : null}
        {!fb.grade.accepted ? fb.grade.missed.map((m) => <P key={m.label} small muted>• {m.coaching}</P>) : null}
        {fb.consequences.map((t, i) => <Text key={i} style={{ color: c.text, fontSize: 15, lineHeight: 21, fontWeight: "600" }}>{t}</Text>)}
        {fb.reveal && !run.done ? <Text style={{ color: c.text, fontSize: 15.5, lineHeight: 22 }}>{fb.reveal}</Text> : null}
      </View>
    </Arrive>
  ) : null;

  const d = run.done ? debrief(run) : null;
  const review = d ? (
    <>
      <H>After-action review</H>
      <P muted small>{d.firstTry} of {d.phases} phases covered on the first try · {d.events} live event{d.events === 1 ? "" : "s"}</P>
      {Object.entries(d.scores).map(([k, v]) => <Bar key={k} label={k} value={v as number} />)}
      {d.complaintRisk || d.forceReview ? <Card tone="danger" title="Flags" body={[d.complaintRisk ? "Your communication raised the risk of a complaint." : "", d.forceReview ? "Force language in your answers would trigger a use-of-force review." : ""].filter(Boolean).join(" ")} /> : null}
      {d.coaching.length ? (
        <Group title="Things to work on" inset={56}>
          {d.coaching.map(([label, tip]) => <GroupRow key={label} icon="bulb-outline" hue="amber" title={label} sub={tip} titleLines={2} />)}
        </Group>
      ) : null}
      <Button label="Run it again" onPress={() => { setRun(startLive(call)); setFb(null); setDraft(""); }} />
      <Button kind="ghost" label="Back to training" onPress={() => router.back()} />
    </>
  ) : null;

  const scene = (
    <>
      <Stack.Screen options={{ title: call.title }} />
      {run.turns.length === 0 ? <Card icon="radio" title="Dispatch" body={`${call.dispatch}\n\nFocus: ${call.objective}`} tone="accent" /> : null}
      {!wide && feedback}
      {cur ? (
        <>
          <View style={{ gap: 6, paddingTop: 4 }}>
            <Text style={{ color: cur.kind === "event" ? c.danger : c.muted, fontSize: 14, fontWeight: "600" }}>
              {cur.kind === "event" ? `LIVE EVENT · ${cur.title}` : `Phase ${run.stage + 1} of ${call.stages.length} · ${cur.title}`}
            </Text>
            <Text style={{ color: c.text, fontSize: 20, lineHeight: 29 }}>{cur.prompt}</Text>
          </View>
          <Field label="What do you do?" value={draft} onChangeText={setDraft} multiline
            placeholder="Describe your actions and why, the way you'd explain them to your FTO."
            hint="Tap the microphone on your keyboard to talk instead of type." />
          <Button label="Submit" icon="send" onPress={submit} disabled={!draft.trim()} />
        </>
      ) : null}
      {!wide && review}
      {!d ? status : null}
      <P muted small>Fictional training call. Not legal advice or certification. Your agency's policy and your state's current law control.</P>
    </>
  );
  return wide ? <TwoPane left={scene} right={<>{feedback ?? <Card title="Feedback" body="Your FTO feedback on each answer appears here." />}{review}</>} /> : <Screen>{scene}</Screen>;
}
