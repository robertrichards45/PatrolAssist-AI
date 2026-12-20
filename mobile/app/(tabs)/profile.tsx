import { router } from "expo-router";
import { View } from "react-native";
import { useAgency } from "../../src/context";
import { Mastery } from "../../src/core/learning";
import { COMPETENCIES } from "../../src/core/scenarios";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { K, useStored } from "../../src/store";
import { RADIUS, usePalette } from "../../src/theme";
import { Group, GroupRow, Icon, Screen, Text } from "../../src/ui";
import { BadgeEmblem } from "../../src/premium";

export default function Profile() {
  const c = usePalette();
  const { profile, pack } = useAgency();
  const [mastery] = useStored<Mastery>(K.mastery, {});
  if (!profile) return <Screen>{null}</Screen>;
  const names = profile.jurisdictions.map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  const scored = COMPETENCIES.filter((k) => mastery[k]);
  const avg = scored.length ? Math.round(scored.reduce((a, k) => a + (mastery[k]?.score ?? 0), 0) / COMPETENCIES.length) : 0;
  return (
    <Screen>
      {/* Identity header: a badge plate, the role in condensed type, and where they serve. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 }}>
        <BadgeEmblem size={66} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text condensed style={{ color: c.text, fontSize: 28, fontWeight: "600" }}>{profile.role}</Text>
          <Text style={{ color: c.muted, fontSize: 15 }}>{pack.source === "imported" ? pack.label : profile.agencyType}{names[0] ? `, ${names[0]}` : ""}</Text>
        </View>
      </View>
      <Group title="Agency">
        <GroupRow icon="business-outline" title="Agency type" value={profile.agencyType} />
        <GroupRow icon="location-outline" title="Primary jurisdiction" value={names[0] ?? "Not set"} />
        {names.length > 1 ? <GroupRow icon="map-outline" title="Also covers" value={names.slice(1).join(", ")} /> : null}
        <GroupRow icon="create-outline" title="Change agency or jurisdictions" onPress={() => router.push("/onboarding")} />
      </Group>
      <Group title="Your progress">
        <GroupRow icon="school-outline" title="Training mastery" value={scored.length ? `${avg}%` : "Not started"} onPress={() => router.push("/training")} />
        <GroupRow icon="ribbon-outline" title="Qualifications" onPress={() => router.push("/quals")} />
        <GroupRow icon="stats-chart-outline" title="My activity" onPress={() => router.push("/activity")} />
      </Group>
      <Group>
        <GroupRow icon="help-circle-outline" title="Help center" onPress={() => router.push("/help")} />
        <GroupRow icon="settings-outline" title="Settings" onPress={() => router.push("/settings")} />
        <GroupRow icon="lock-closed-outline" title="Privacy" onPress={() => router.push("/privacy")} />
        <GroupRow icon="document-text-outline" title="Terms & disclaimers" onPress={() => router.push("/terms")} />
      </Group>
    </Screen>
  );
}
