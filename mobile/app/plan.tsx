import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { api, OfflineError } from "../src/api";
import { isBillingConfigured, restoreEntitlements, SUBSCRIPTION_PLANS } from "../src/billing";
import { Bar, Button, Card, Empty, H, P, Row, Screen } from "../src/ui";

export default function Plan() {
  const [me, setMe] = useState<Awaited<ReturnType<typeof api.me>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const billingLive = isBillingConfigured();

  const load = () => {
    setErr(null);
    api.me().then(setMe).catch((e) => (e instanceof OfflineError ? setOffline(true) : setErr((e as Error).message)));
  };
  useEffect(() => { load(); }, []);

  async function restore() {
    setBusy(true);
    try {
      const r = await restoreEntitlements();
      load();
      Alert.alert("Entitlements checked", `Active plan: ${SUBSCRIPTION_PLANS.find((p) => p.id === r.tier)?.name ?? r.tier}`);
    } catch (e) {
      Alert.alert("Couldn't restore", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Plan & usage" }} />
      {offline && <Card icon="person-circle-outline" title="Offline access" body="Law lookup, reports, review, and training work offline on this phone. Connect to the internet to check your AI usage and entitlements." />}
      {err ? <Empty text={err} /> : me && (
        <Card title={`Your plan: ${SUBSCRIPTION_PLANS.find((p) => p.id === me.tier)?.name ?? me.tier}`} body={me.tier_source === "department" ? "Provided by your department." : billingLive ? "Verified by PatrolAssist server." : "Beta access: core features unlocked while subscriptions are in review."}>
          <Bar label={`AI requests today: ${me.ai_used_today} of ${me.ai_limit_per_day}`} value={Math.round((me.ai_used_today / Math.max(1, me.ai_limit_per_day)) * 100)} />
          {billingLive ? <Row wrap>
            <Button small kind="ghost" label={busy ? "Checking…" : "Restore purchases"} disabled={busy} onPress={() => void restore()} />
          </Row> : null}
        </Card>
      )}
      <H>Plans & features</H>
      {SUBSCRIPTION_PLANS.map((p) => (
        <Card key={p.id} title={p.name} badge={billingLive ? p.proposedPrice : p.id === "free" ? "Active in beta" : "Coming later"} body={`${p.aiLimit}\n${p.features}`} tone={me?.tier === p.id ? "accent" : undefined} />
      ))}
      <Row wrap>
        <Button small kind="ghost" label="Terms & disclaimers" onPress={() => router.push("/terms")} />
        <Button small kind="ghost" label="Privacy" onPress={() => router.push("/privacy")} />
      </Row>
      <P muted small>Subscriptions are managed through Apple App Store when activated. Urgent law corrections are never limited by plan.</P>
    </Screen>
  );
}
