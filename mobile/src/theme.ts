import { useColorScheme } from "react-native";

/**
 * PatrolAssist identity — "dash light".
 *
 * Built for a patrol car at night: a deep blue-slate cab, warm off-white text that doesn't
 * glare, and amber (the color of dash and scene lighting, kind to night vision) reserved for
 * the one primary action on a screen. Daylight mode is concrete grey with ink text for glare.
 * Status colors are used for status only, never for decoration.
 */
const dark = {
  bg: "#0F1720",        // cab
  bgTop: "#141F2B",
  card: "#16212D",      // panel
  cardAlt: "#1C2937",   // raised panel / pressed
  border: "#2A3949",    // rule
  text: "#ECE7DC",      // ink (warm, low glare)
  muted: "#A2ADBA",
  faint: "#8390A0",     // ≥ 4.5:1 on every dark surface
  accent: "#F2A541",    // dash amber — fills
  accentText: "#F2A541",// amber used as text/icon
  onAccent: "#1B1206",  // ink on amber
  accentSoft: "rgba(242,165,65,0.14)",
  gold: "#F2A541",
  goldSoft: "rgba(242,165,65,0.14)",
  info: "#8FB3D9",      // steel blue: links, neutral info
  infoSoft: "rgba(143,179,217,0.14)",
  warn: "#F2A541",
  success: "#67C29A",
  successSoft: "rgba(103,194,154,0.14)",
  danger: "#E86B5C",
  dangerSoft: "rgba(232,107,92,0.14)",
  shadow: "#000000",
  statusBar: "light" as "light" | "dark",
};

const light: typeof dark = {
  bg: "#E9EDF0",        // concrete
  bgTop: "#E1E6EA",
  card: "#FFFFFF",
  cardAlt: "#F3F5F7",
  border: "#D0D8DF",
  text: "#15202B",
  muted: "#4B5763",
  faint: "#606C78",     // ≥ 4.5:1 on every light surface
  accent: "#E8982F",
  accentText: "#9A5800", // amber dark enough to read on white
  onAccent: "#1B1206",
  accentSoft: "rgba(232,152,47,0.14)",
  gold: "#9A5800",
  goldSoft: "rgba(232,152,47,0.14)",
  info: "#2F5F8F",
  infoSoft: "rgba(47,95,143,0.10)",
  warn: "#9A5800",
  success: "#1E7F55",
  successSoft: "rgba(30,127,85,0.10)",
  danger: "#B9402E",
  dangerSoft: "rgba(185,64,46,0.10)",
  shadow: "#15202B",
  statusBar: "dark",
};

export type Palette = typeof dark;

export function usePalette(): Palette {
  return useColorScheme() === "light" ? light : dark;
}

/**
 * Type: Barlow (letterforms from California highway signage) for text, Barlow Condensed
 * for titles, citations and numbers. Families are picked per weight because custom fonts
 * don't synthesize bold reliably on Android.
 */
export const FONTS = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",
  semibold: "Barlow_600SemiBold",
  bold: "Barlow_700Bold",
  condMedium: "BarlowCondensed_500Medium",
  condSemibold: "BarlowCondensed_600SemiBold",
  condBold: "BarlowCondensed_700Bold",
} as const;

/** Type scale (pt). Ratio ~1.2 for text; titles step up in condensed. */
export const TYPE = {
  caption: 12.5,
  small: 14,
  body: 16,
  lead: 18,
  title: 22,   // condensed
  display: 34, // condensed
} as const;

/** Radius by role, not one radius for everything. */
export const RADIUS = { plate: 6, control: 10, row: 12, panel: 14 } as const;

/**
 * Kept for older call sites. Tools are no longer color-coded (icons are monochrome; amber
 * marks the primary action), so every key resolves to the neutral icon tone.
 */
export const TOOL_COLORS = {
  blue: "", indigo: "", teal: "", green: "", gold: "", orange: "", red: "", pink: "", slate: "", cyan: "",
} as const;
