import * as LocalAuthentication from "expo-local-authentication";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSettings } from "../src/context";
import { usePalette } from "../src/theme";
import { Button, P } from "../src/ui";

export default function RootLayout() {
  const c = usePalette();
  const [settings] = useSettings();
  const [unlocked, setUnlocked] = useState(false);

  async function unlock() {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Unlock PatrolAssist" });
    if (r.success) setUnlocked(true);
  }
  useEffect(() => { if (settings.biometricLock && !unlocked) void unlock(); }, [settings.biometricLock]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => { if (st === "background" && settings.biometricLock) setUnlocked(false); });
    return () => sub.remove();
  }, [settings.biometricLock]);

  const locked = settings.biometricLock && !unlocked;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="auto" />
      {locked ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
          <P>PatrolAssist is locked.</P>
          <Button label="Unlock" onPress={unlock} />
        </View>
      ) : (
        <Stack screenOptions={{ contentStyle: { backgroundColor: c.bg }, headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerBackTitle: "Back" }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      )}
    </GestureHandlerRootView>
  );
}
