import { useColorScheme } from "react-native";
import { K, useStored } from "./store";

/**
 * PatrolAssist identity, two looks that follow the phone's appearance setting.
 *
 * Night watch (dark): a deep blue-black cab lit from above by a soft blue glow, raised panels
 * with a faint top highlight, and amber — the color of dash and scene lighting, kind to night
 * vision — for the one primary action. Each tool family has its own hue so you find it by color.
 *
 * Daylight (light): a navy header band like a uniform, white cards that float on soft shadows,
 * pastel icon discs and the same amber for the primary action. Crisp in direct sun.
 */
/** A tool family color: `solid` gradient for full-color cards (text `fg` on it), `soft` tint with `ink` icons for small plates. */
const ACCENTS = {
  steel: { dark: "#3978B8", darkText: "#60A5FA", light: "#2563EB", lightText: "#1D4ED8", on: "#FFFFFF", softDark: "rgba(57,120,184,0.16)", softLight: "rgba(37,99,235,0.10)" },
  slate: { dark: "#64748B", darkText: "#94A3B8", light: "#475569", lightText: "#334155", on: "#FFFFFF", softDark: "rgba(100,116,139,0.18)", softLight: "rgba(71,85,105,0.10)" },
  amber: { dark: "#D9A441", darkText: "#E5B85C", light: "#B45309", lightText: "#92400E", on: "#0A101C", softDark: "rgba(217,164,65,0.15)", softLight: "rgba(180,83,9,0.10)" },
  green: { dark: "#22A06B", darkText: "#4ADE80", light: "#15803D", lightText: "#166534", on: "#FFFFFF", softDark: "rgba(34,160,107,0.16)", softLight: "rgba(21,128,61,0.10)" },
} as const;

type Hue = { solid: [string, string]; soft: string; fg: string; ink: string };
const dark = {
  scheme: "dark" as "dark" | "light",
  bg: "#0A101C",
  bgTop: "#141D2B",
  glow: "rgba(57,120,184,0.12)",
  card: "#1C2737",
  cardTop: "#1C2737",
  cardAlt: "#141D2B",
  border: "#2A374B",
  hairline: "rgba(241,245,249,0.08)",
  highlight: "rgba(241,245,249,0.04)",
  text: "#F1F5F9",
  muted: "#94A3B8",
  faint: "#7B8BA1",
  accent: "#3978B8",
  accent2: "#2C5E92",
  accentText: "#60A5FA",
  onAccent: "#FFFFFF",
  accentSoft: "rgba(57,120,184,0.16)",
  gold: "#D9A441",
  goldSoft: "rgba(217,164,65,0.14)",
  info: "#60A5FA",
  infoSoft: "rgba(57,120,184,0.16)",
  warn: "#D9A441",
  success: "#22A06B",
  successSoft: "rgba(34,160,107,0.14)",
  danger: "#DC4545",
  dangerSoft: "rgba(220,69,69,0.14)",
  shadow: "#000000",
  band: ["#141D2B", "#0A101C"] as [string, string],
  bandText: "#F1F5F9",
  bandMuted: "#94A3B8",
  tabBar: "#0E1624",
  headerBg: "#0A101C",
  statusBar: "light" as "light" | "dark",
  hues: {
    blue: { solid: ["#3978B8", "#2C5E92"], soft: "rgba(57,120,184,0.15)", fg: "#FFFFFF", ink: "#60A5FA" },
    violet: { solid: ["#5B5FC7", "#484BA3"], soft: "rgba(91,95,199,0.15)", fg: "#FFFFFF", ink: "#9397EA" },
    green: { solid: ["#22A06B", "#1A7F54"], soft: "rgba(34,160,107,0.15)", fg: "#FFFFFF", ink: "#4ADE80" },
    cyan: { solid: ["#0E7490", "#0C5E75"], soft: "rgba(14,116,144,0.16)", fg: "#FFFFFF", ink: "#38BDF8" },
    amber: { solid: ["#D9A441", "#B8862B"], soft: "rgba(217,164,65,0.15)", fg: "#0A101C", ink: "#E5B85C" },
    rose: { solid: ["#DC4545", "#B53434"], soft: "rgba(220,69,69,0.15)", fg: "#FFFFFF", ink: "#F87171" },
    slate: { solid: ["#475569", "#334155"], soft: "rgba(148,163,184,0.14)", fg: "#FFFFFF", ink: "#94A3B8" },
  } as Record<HueKey, Hue>,
};
export type HueKey = "blue" | "violet" | "green" | "cyan" | "amber" | "rose" | "slate";

const light: typeof dark = {
  scheme: "light",
  bg: "#F3F5F8",
  bgTop: "#F3F5F8",
  glow: "rgba(0,0,0,0)",
  card: "#FFFFFF",
  cardTop: "#FFFFFF",
  cardAlt: "#EEF2F6",
  border: "#E1E6ED",
  hairline: "#E5E9EF",
  highlight: "rgba(255,255,255,0)",
  text: "#0F172A",
  muted: "#586477",
  faint: "#64708A",             // ≥ 4.5:1 on white and on the page
  accent: "#E5A23A",
  accent2: "#C98A1E",
  accentText: "#94580A",        // amber dark enough to read on white
  onAccent: "#1B1206",
  accentSoft: "rgba(201,138,30,0.12)",
  gold: "#94580A",
  goldSoft: "rgba(201,138,30,0.12)",
  info: "#2D5A94",
  infoSoft: "#EAF0F8",
  warn: "#94580A",
  success: "#1D7A57",
  successSoft: "#E6F3ED",
  danger: "#B9332A",
  dangerSoft: "#FBECEA",
  shadow: "#0F172A",
  band: ["#132440", "#0E1B30"],
  bandText: "#FFFFFF",
  bandMuted: "#A3B1C6",
  tabBar: "rgba(255,255,255,0.98)",
  headerBg: "#F3F5F8",
  statusBar: "dark",
  hues: {
    blue: { solid: ["#355A8A", "#2A4870"], soft: "#EAF0F8", fg: "#FFFFFF", ink: "#2D5A94" },
    violet: { solid: ["#55548A", "#444373"], soft: "#EFEEF8", fg: "#FFFFFF", ink: "#4F4C99" },
    green: { solid: ["#2C6A58", "#235647"], soft: "#E7F3EE", fg: "#FFFFFF", ink: "#2A6B55" },
    cyan: { solid: ["#2D627B", "#244F64"], soft: "#E6F1F6", fg: "#FFFFFF", ink: "#28637E" },
    amber: { solid: ["#E5A23A", "#C98A1E"], soft: "#FBF1DF", fg: "#1B1206", ink: "#94580A" },
    rose: { solid: ["#854450", "#6E3843"], soft: "#F8ECEE", fg: "#FFFFFF", ink: "#93394A" },
    slate: { solid: ["#465264", "#394353"], soft: "#EEF1F5", fg: "#FFFFFF", ink: "#4B5B72" },
  },
};

/** Lift for cards and panels: a soft shadow in daylight, a hairline and top highlight at night. */
export function elevation(c: Palette, level: 1 | 2 = 1) {
  if (c.scheme === "dark") return { borderWidth: 1, borderColor: c.border };
  return {
    shadowColor: c.shadow, borderWidth: 1, borderColor: c.border, shadowOpacity: level === 1 ? 0.04 : 0.08, shadowRadius: level === 1 ? 6 : 14, shadowOffset: { width: 0, height: level === 1 ? 2 : 6 },
    elevation: level === 1 ? 2 : 6,
  };
}

export type Palette = typeof dark;

export function usePalette(): Palette {
  const sys = useColorScheme();
  const [s] = useStored<{ theme?: "system" | "dark" | "light"; accent?: keyof typeof ACCENTS }>(K.settings, {});
  const mode = s.theme === "dark" || s.theme === "light" ? s.theme : sys;
  const base = mode === "light" ? light : dark;
  const acc = ACCENTS[s.accent ?? "steel"] ?? ACCENTS.steel;
  if (mode === "light") {
    return { ...base, accent: acc.light, accentText: acc.lightText, onAccent: acc.on, accentSoft: acc.softLight };
  }
  return { ...base, accent: acc.dark, accentText: acc.darkText, onAccent: acc.on, accentSoft: acc.softDark };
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
  hand: "Kalam_400Regular",
  handBold: "Kalam_700Bold",
} as const;

/** The notepad: a yellow ruled pad, the same in dark and light mode (paper is paper). */
export const PAPER = { sheet: "#FFF7CC", sheetEdge: "#E9DC9C", rule: "#A9C7E8", margin: "#E9898B", ink: "#1E2A55", inkSoft: "#4A5578", pencil: "#7A6F45", binding: "#2B2F36", coil: "#B9BEC7" } as const;

/** Type scale (pt). Ratio ~1.2 for text; titles step up in condensed. */
export const TYPE = {
  caption: 12.5,
  small: 14,
  body: 16,
  lead: 18,
  title: 22,   // condensed
  display: 34, // condensed
} as const;

/** Radius by role, restrained enterprise geometry. */
export const RADIUS = { plate: 6, control: 8, row: 10, panel: 12 } as const;

/** Tool families by hue. Older call sites pass these names to Tile's color. */
export const TOOL_COLORS: Record<string, HueKey> = {
  blue: "blue", indigo: "violet", teal: "green", green: "green", gold: "amber", orange: "amber", red: "rose", pink: "rose", slate: "slate", cyan: "cyan",
};
