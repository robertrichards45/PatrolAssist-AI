import { Tabs } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { autoSyncLaw } from "../../src/lawAutoSync";
import { syncDepartment } from "../../src/department";
import { registerPush } from "../../src/pushRegister";
import { usePalette } from "../../src/theme";

export default function TabsLayout() {
  const c = usePalette();
  useEffect(() => {
    void autoSyncLaw(); void syncDepartment(); void registerPush();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") { void autoSyncLaw(); void syncDepartment(); } });
    return () => sub.remove();
  }, []);
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarIconStyle: { display: "none" },
        tabBarLabelStyle: { fontSize: 13, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="tools" options={{ title: "Tools" }} />
      <Tabs.Screen name="assistant" options={{ title: "Assistant" }} />
      <Tabs.Screen name="updates" options={{ title: "Updates" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
