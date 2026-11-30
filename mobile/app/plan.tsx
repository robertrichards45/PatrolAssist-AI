import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { api, OfflineError } from "../src/api";
import { Bar, Card, Empty, H, P, Screen } from "../src/ui";

const PLANS = [
  { id: "free", name: "Free", price: "$0", features: "Law lookup, report writer from your facts, review, training basics, 5 AI requests a day" },
  { id: "officer_pro", name: "Officer Pro", price: "$9.99 a month", features: "AI report polish, assistant, law update briefings, 100 AI requests a day" },
  { id: "professional", name: "Professional", price: "$14.99 a month", features: "Everything in Pro plus advanced training, 300 AI requests a day" },
  { id: "department", name: "Department", price: "Custom", features: "Department policies, wording pack, required report items, 1,000 AI requests a day" },
];

export default function Plan() {
  const [me, setMe] = useState<Awaited<ReturnType<typeof api.me>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => { api.me().then(setMe).catch((e) => (e instanceof OfflineError ? setOffline(true) : setErr((e as Error).message))); }, []);
  return (
    <Screen>
      <Stack.Screen options={{ title: "Plan & usage" }} />
      {offline && <Card icon="person-circle-outline" title="Your plan: Free" body="Everything on this phone works without an account: law lookup, reports, review, training. Plans with AI features start when your account is connected." />}
      {err ? <Empty text={err} /> : me && (
        <Card title={`Your plan: ${PLANS.find((p) => p.id === me.tier)?.name ?? me.tier}`} body={me.tier_source === "department" ? "Provided by your department." : undefined}>
          <Bar label={`AI requests today: ${me.ai_used_today} of ${me.ai_limit_per_day}`} value={Math.round((me.ai_used_today / Math.max(1, me.ai_limit_per_day)) * 100)} />
        </Card>
      )}
      <H>Plans</H>
      {PLANS.map((p) => <Card key={p.id} title={p.name} badge={p.price} body={p.features} tone={me?.tier === p.id ? "accent" : undefined} />)}
      <P muted small>Prices are proposed until subscriptions launch in the App Store and Google Play. Urgent law corrections are never limited by plan.</P>
    </Screen>
  );
}
