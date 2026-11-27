import { useColorScheme } from "react-native";

/** PatrolAssist visual identity: midnight navy, steel, professional blue, badge gold. */
const dark = {
  bg: "#070D1A",
  bgTop: "#0D1A33",       // gradient top for hero headers
  card: "#111B2E",
  cardAlt: "#16233B",
  border: "#22314D",
  text: "#F2F5FA",
  muted: "#93A3BD",
  accent: "#3D8BFD",       // professional blue
  accentSoft: "rgba(61,139,253,0.16)",
  gold: "#F5B942",         // badge gold
  goldSoft: "rgba(245,185,66,0.16)",
  warn: "#F5B942",
  success: "#2BB673",
  successSoft: "rgba(43,182,115,0.16)",
  danger: "#E5484D",
  dangerSoft: "rgba(229,72,77,0.16)",
  shadow: "#000000",
};

const light = {
  bg: "#F3F6FB",
  bgTop: "#DCE7FA",
  card: "#FFFFFF",
  cardAlt: "#F7F9FD",
  border: "#D7DFEC",
  text: "#0B1426",
  muted: "#55627A",
  accent: "#1F6FEB",
  accentSoft: "rgba(31,111,235,0.10)",
  gold: "#B7791F",
  goldSoft: "rgba(183,121,31,0.12)",
  warn: "#A86B00",
  success: "#13834F",
  successSoft: "rgba(19,131,79,0.10)",
  danger: "#C62828",
  dangerSoft: "rgba(198,40,40,0.10)",
  shadow: "#22314D",
};

export type Palette = typeof dark;

export function usePalette(): Palette {
  return useColorScheme() === "light" ? light : dark;
}

/** Per-tool accent colors (same in light and dark) so tools are recognisable at a glance. */
export const TOOL_COLORS = {
  blue: "#3D8BFD",
  indigo: "#6E6AF6",
  teal: "#14B8A6",
  green: "#2BB673",
  gold: "#F5B942",
  orange: "#F97316",
  red: "#E5484D",
  pink: "#EC4899",
  slate: "#64748B",
  cyan: "#06B6D4",
} as const;
