// Import only the weights the app uses; the package index would bundle all 36 styles of each family.
import { Barlow_400Regular } from "@expo-google-fonts/barlow/400Regular";
import { Barlow_500Medium } from "@expo-google-fonts/barlow/500Medium";
import { Barlow_600SemiBold } from "@expo-google-fonts/barlow/600SemiBold";
import { Barlow_700Bold } from "@expo-google-fonts/barlow/700Bold";
import { BarlowCondensed_500Medium } from "@expo-google-fonts/barlow-condensed/500Medium";
import { BarlowCondensed_600SemiBold } from "@expo-google-fonts/barlow-condensed/600SemiBold";
import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed/700Bold";
import { Kalam_400Regular } from "@expo-google-fonts/kalam/400Regular";
import { Kalam_700Bold } from "@expo-google-fonts/kalam/700Bold";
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
import { Button, P, Text, useHeaderStyle } from "../src/ui";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, ScrollView } from "react-native";
import { clearProfile } from "../src/profile";
import { deleteAll } from "../src/store";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const c = usePalette();
  const [settings] = useSettings();
  const [unlocked, setUnlocked] = useState(false);
  const header = useHeaderStyle();
  // Fonts ship inside the app (no network). If loading fails we fall back to the system font rather than block.
  const [fontsLoaded, fontError] = useFonts({ Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, Barlow_700Bold, BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, Kalam_400Regular, Kalam_700Bold });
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

/**
 * If any screen throws, show this instead of a blank or crashed app. "Try again" re-renders the
 * screen; resetting app data is the last resort and asks first.
 */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const c = usePalette();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 24, paddingTop: 96, gap: 16 }}>
      <Text condensed style={{ color: c.text, fontSize: 30, fontWeight: "600" }}>Something went wrong on this screen</Text>
      <P muted>Your reports, notes and statements are saved on this phone. Try again first. If the same screen keeps failing, resetting app data starts PatrolAssist fresh.</P>
      <Button label="Try again" onPress={() => void retry()} />
      <Button kind="ghost" label="Reset app data" onPress={() => Alert.alert("Reset app data?", "This deletes everything PatrolAssist stores on this phone: reports, notes, statements, training progress and settings. It can't be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete everything", style: "destructive", onPress: async () => { await deleteAll().catch(() => AsyncStorage.clear()); await clearProfile().catch(() => undefined); await retry(); } },
      ])} />
      <Text selectable style={{ color: c.faint, fontSize: 12 }}>{error.message}</Text>
    </ScrollView>
  );
}
