import { useColorScheme } from "react-native";

const dark = {
  bg: "#0B1426", // midnight navy
  card: "#152238",
  border: "#24344F",
  text: "#F2F5FA",
  muted: "#9AA8BF",
  accent: "#3D8BFD", // professional blue
  warn: "#F5B942",
};

const light = {
  bg: "#F4F6FA",
  card: "#FFFFFF",
  border: "#D5DCE8",
  text: "#0B1426",
  muted: "#55627A",
  accent: "#1F6FEB",
  warn: "#A86B00",
};

export type Palette = typeof dark;

export function usePalette(): Palette {
  return useColorScheme() === "light" ? light : dark;
}
