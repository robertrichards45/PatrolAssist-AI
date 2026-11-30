import { Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, Barlow_700Bold } from "@expo-google-fonts/barlow";
import { BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import { useFonts } from "expo-font";
import * as LocalAuthentication from "expo-local-authentication";
import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSettings } from "../src/context";
import { usePalette } from "../src/theme";
import { Button, P, useHeaderStyle } from "../src/ui";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const c = usePalette();
  const [settings] = useSettings();
  const [unlocked, setUnlocked] = useState(false);
  const header = useHeaderStyle();
  // Fonts ship inside the app (no network). If loading fails we fall back to the system font rather than block.
  const [fontsLoaded, fontError] = useFonts({ Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, Barlow_700Bold, BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  const ready = fontsLoaded || !!fontError;
  useEffect(() => { if (ready) void SplashScreen.hideAsync().catch(() => undefined); }, [ready]);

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
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.statusBar} />
      {locked ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
          <P>PatrolAssist is locked. Unlock with Face ID, Touch ID or your passcode.</P>
          <Button label="Unlock" onPress={unlock} />
        </View>
      ) : (
        <Stack screenOptions={{ contentStyle: { backgroundColor: c.bg }, ...header, headerBackTitle: "Back" }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      )}
    </GestureHandlerRootView>
  );
}
