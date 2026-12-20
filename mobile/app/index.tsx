import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useSettings } from "../src/context";
import { useProfile } from "../src/profile";

export default function Index() {
  const { profile } = useProfile();
  const [settings] = useSettings();
  if (profile === undefined) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }
  const start = settings.defaultTab ? (`/${settings.defaultTab}` as const) : "/home";
  return <Redirect href={profile ? start : "/onboarding"} />;
}
