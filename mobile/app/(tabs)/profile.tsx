import { router } from "expo-router";
import { useAgency } from "../../src/context";
import { Mastery } from "../../src/core/learning";
import { COMPETENCIES } from "../../src/core/scenarios";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { K, useStored } from "../../src/store";
import { Bar, Button, Card, H, Screen } from "../../src/ui";

export default function Profile() {
  const { profile, pack } = useAgency();
  const [mastery] = useStored<Mastery>(K.mastery, {});
  if (!profile) return <Screen>{null}</Screen>;
  const names = profile.jurisdictions.map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  return (
    <Screen>
      <Card title={profile.role} body={`${profile.agencyType}${pack.source === "imported" ? ` · ${pack.label}` : ""}`} />
      <Card title="Jurisdictions" body={names.map((n, i) => (i === 0 ? `${n} (primary)` : n)).join("\n")} />
      <H>Training progress</H>
      {COMPETENCIES.map((c) => <Bar key={c} label={c} value={mastery[c]?.score ?? 0} empty={!mastery[c]} />)}
      <Button kind="ghost" label="My activity" onPress={() => router.push("/activity")} />
      <Button kind="ghost" label="Settings" onPress={() => router.push("/settings")} />
    </Screen>
  );
}
