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
  laws: ["book", "book-outline"],
  assistant: ["chatbubble-ellipses", "chatbubble-ellipses-outline"],
  tools: ["grid", "grid-outline"],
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
        screenOptions={({ route }) => ({
          ...header,
          tabBarStyle: {
            backgroundColor: c.tabBar,
            borderTopWidth: 1,
            borderTopColor: c.border,
            height: 60 + Math.max(insets.bottom, 6),
            paddingTop: 6,
            paddingBottom: Math.max(insets.bottom, 8),
          },
          tabBarActiveTintColor: c.accentText,
          tabBarInactiveTintColor: c.faint,
          tabBarLabelStyle: { fontSize: 11, fontFamily: FONTS.semibold },
          tabBarIcon: ({ focused, color, size }) => {
            const icons = TAB_ICONS[route.name as keyof typeof TAB_ICONS];
            return icons ? <Ionicons name={focused ? icons[0] : icons[1]} size={size} color={color as string} /> : null;
          },
        })}
      >
        <Tabs.Screen name="home" options={{ title: "Home", headerShown: false }} />
        <Tabs.Screen name="laws" options={{ title: "Laws", headerShown: false }} />
        <Tabs.Screen name="assistant" options={{ title: "Assistant" }} />
        <Tabs.Screen name="tools" options={{ title: "Tools" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
        <Tabs.Screen name="updates" options={{ href: null, title: "Updates" }} />
      </Tabs>
    <ReachabilityBanner />
    </View>
  );
}
