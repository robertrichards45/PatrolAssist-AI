import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { syncDepartment } from "../../src/department";
import { autoSyncLaw } from "../../src/lawAutoSync";
import { seedLawPack } from "../../src/lawPack";
import { registerPush } from "../../src/pushRegister";
import { FONTS, usePalette } from "../../src/theme";
import { useHeaderStyle } from "../../src/ui";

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
  useEffect(() => {
    void seedLawPack().then(() => autoSyncLaw()); void syncDepartment(); void registerPush();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") { void autoSyncLaw(); void syncDepartment(); } });
    return () => sub.remove();
  }, []);
  return (
    <Tabs
      screenOptions={({ route }) => ({
        ...header,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border, height: 86, paddingTop: 8 },
        tabBarActiveTintColor: c.accentText,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: { fontSize: 12, fontFamily: FONTS.medium },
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
  );
}
