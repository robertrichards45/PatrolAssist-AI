import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { api, OfflineError } from "../src/api";
import { Bar, Card, Empty, H, P, Screen } from "../src/ui";

const PLANS = [
  { id: "free", name: "Standard Access", badge: "Free", features: "Offline law lookup, report writer from your facts, review, training, and daily AI assistant access." },
  { id: "department", name: "Department Edition", badge: "Agency", features: "Department policy library, custom agency wording pack, and required report items provided by your agency." },
];

export default function Plan() {
  const [me, setMe] = useState<Awaited<ReturnType<typeof api.me>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => { api.me().then(setMe).catch((e) => (e instanceof OfflineError ? setOffline(true) : setErr((e as Error).message))); }, []);
  return (
    <Screen>
      <Stack.Screen options={{ title: "Plan & usage" }} />
      {offline && <Card icon="person-circle-outline" title="Standard Access" body="Everything on this phone works offline: law lookup, reports, review, and training. Connect to the internet for AI assistant and case law search." />}
      {err ? <Empty text={err} /> : me && (
        <Card title={`Your plan: ${PLANS.find((p) => p.id === me.tier)?.name ?? me.tier}`} body={me.tier_source === "department" ? "Provided by your department." : undefined}>
          <Bar label={`AI requests today: ${me.ai_used_today} of ${me.ai_limit_per_day}`} value={Math.round((me.ai_used_today / Math.max(1, me.ai_limit_per_day)) * 100)} />
        </Card>
      )}
      <H>Access</H>
      {PLANS.map((p) => <Card key={p.id} title={p.name} badge={p.badge} body={p.features} tone={me?.tier === p.id ? "accent" : undefined} />)}
      <P muted small>All core features in this release are free with no in-app purchase required. Urgent law corrections are never limited by plan.</P>
    </Screen>
  );
}
