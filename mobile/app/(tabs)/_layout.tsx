import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, onReachability } from "../../src/api";
import { syncDepartment } from "../../src/department";
import { autoSyncLaw } from "../../src/lawAutoSync";
import { seedLawPack } from "../../src/lawPack";
import { updateLawOnline } from "../../src/lawOnlineUpdate";
import { registerPush } from "../../src/pushRegister";
import { FONTS, usePalette } from "../../src/theme";
import { Text, useHeaderStyle } from "../../src/ui";

/** Shown above the tab bar while the agency server can't be reached. Everything on the phone keeps working. */
function ReachabilityBanner() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [ok, setOk] = useState(true);
  const [checking, setChecking] = useState(false);
  useEffect(() => onReachability(setOk), []);
  if (ok) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom - 8, 14) + 80 }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Can't reach the server. Tap to try again."
        onPress={async () => { setChecking(true); try { await api.health(); } catch { /* banner stays */ } setChecking(false); }}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.warn }} />
        <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>Can't reach the server. Saved work and built-in laws still work.</Text>
        <Text style={{ color: c.accentText, fontSize: 14, fontWeight: "600" }}>{checking ? "Checking" : "Retry"}</Text>
      </Pressable>
    </View>
  );
}

const TAB_ICONS = {
  home: ["home", "home-outline"],
  tools: ["grid", "grid-outline"],
  assistant: ["chatbubble-ellipses", "chatbubble-ellipses-outline"],
  updates: ["notifications", "notifications-outline"],
  profile: ["person-circle", "person-circle-outline"],
} as const;

export default function TabsLayout() {
  const c = usePalette();
  const header = useHeaderStyle();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    void seedLawPack().then(() => updateLawOnline()).then(() => autoSyncLaw()); void syncDepartment(); void registerPush();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") { void updateLawOnline(); void autoSyncLaw(); void syncDepartment(); } });
    return () => sub.remove();
  }, []);
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={({ route }) => ({
        ...header,
        // A floating bar: rounded, lifted off the screen, the content scrolls under it.
        tabBarStyle: {
          position: "absolute", left: 0, right: 0, marginHorizontal: 16, bottom: Math.max(insets.bottom - 8, 14), height: 68, paddingTop: 8, paddingBottom: 8,
          borderRadius: 26, backgroundColor: c.tabBar, borderTopWidth: 0, borderWidth: c.scheme === "dark" ? 1 : 0, borderColor: c.hairline,
          shadowColor: "#000", shadowOpacity: c.scheme === "dark" ? 0.55 : 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 12,
        },
        tabBarActiveTintColor: c.scheme === "dark" ? c.accent : c.text,
        tabBarInactiveTintColor: c.faint,
        tabBarLabelStyle: { fontSize: 11, fontFamily: FONTS.semibold },
        tabBarIcon: ({ focused, color, size }) => {
          const icons = TAB_ICONS[route.name as keyof typeof TAB_ICONS];
          return icons ? <Ionicons name={focused ? icons[0] : icons[1]} size={size + 1} color={color as string} /> : null;
        },
      })}
    >
      <Tabs.Screen name="home" options={{ title: "Home", headerShown: false }} />
      <Tabs.Screen name="tools" options={{ title: "Tools" }} />
      <Tabs.Screen name="assistant" options={{ title: "Assistant" }} />
      <Tabs.Screen name="updates" options={{ title: "Updates" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
    <ReachabilityBanner />
    </View>
  );
}
