import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { usePalette } from "../src/theme";

export default function RootLayout() {
  const c = usePalette();
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    </>
  );
}
