import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { clearProfile, useProfile } from "../../src/profile";
import { usePalette } from "../../src/theme";
import { Card, Screen } from "../../src/ui";

export default function Profile() {
  const c = usePalette();
  const { profile } = useProfile();
  if (!profile) return <Screen>{null}</Screen>;
  const names = profile.jurisdictions.map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);
  return (
    <Screen>
      <Card title="Agency type" body={profile.agencyType} />
      <Card title="Position" body={profile.role} />
      <Card title="Jurisdictions" body={names.map((n, i) => (i === 0 ? `${n} (primary)` : n)).join("\n")} />
      <Pressable
        accessibilityRole="button"
        onPress={async () => {
          await clearProfile();
          router.replace("/onboarding");
        }}
        style={{ minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }}>Change setup</Text>
      </Pressable>
    </Screen>
  );
}
