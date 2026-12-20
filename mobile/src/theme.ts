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
type Hue = { solid: [string, string]; soft: string; fg: string; ink: string };
const dark = {
  scheme: "dark" as "dark" | "light",
  bg: "#0B1017",
  bgTop: "#0E1520",
  glow: "rgba(30,58,104,0.35)",
  card: "#121922",
  cardTop: "#141C26",
  cardAlt: "#1A2330",
  border: "#222C39",
  hairline: "rgba(255,255,255,0.06)",
  highlight: "rgba(255,255,255,0.03)",
  text: "#E7ECF2",
  muted: "#8F9AA9",
  faint: "#818C9B",             // ≥ 4.5:1 on every dark surface
  accent: "#E3A534",            // amber: the one primary action
  accent2: "#C98A1E",
  accentText: "#E8AE45",
  onAccent: "#1B1206",
  accentSoft: "rgba(227,165,52,0.13)",
  gold: "#E3A534",
  goldSoft: "rgba(227,165,52,0.13)",
  info: "#7AA2E0",
  infoSoft: "rgba(122,162,224,0.12)",
  warn: "#E3A534",
  success: "#4CC495",
  successSoft: "rgba(76,196,149,0.12)",
  danger: "#EF7676",
  dangerSoft: "rgba(239,118,118,0.12)",
  shadow: "#000000",
  band: ["rgba(0,0,0,0)", "rgba(0,0,0,0)"] as [string, string],
  bandText: "#E7ECF2",
  bandMuted: "#8F9AA9",
  tabBar: "rgba(14,20,29,0.96)",
  headerBg: "#14243C",          // matches the top of the navy wash so the header melts into it
  statusBar: "light" as "light" | "dark",
  // Muted tool-family tints: enough to find a tool by color, quiet enough to look like work equipment.
  hues: {
    blue: { solid: ["#355A8A", "#2A4870"], soft: "rgba(122,162,224,0.12)", fg: "#FFFFFF", ink: "#8FB2E6" },
    violet: { solid: ["#55548A", "#444373"], soft: "rgba(160,156,220,0.12)", fg: "#FFFFFF", ink: "#ABA8E0" },
    green: { solid: ["#2C6A58", "#235647"], soft: "rgba(111,191,158,0.12)", fg: "#FFFFFF", ink: "#7FC9AA" },
    cyan: { solid: ["#2D627B", "#244F64"], soft: "rgba(121,184,208,0.12)", fg: "#FFFFFF", ink: "#86C2DA" },
    amber: { solid: ["#E3A534", "#C98A1E"], soft: "rgba(227,165,52,0.13)", fg: "#1B1206", ink: "#E8AE45" },
    rose: { solid: ["#854450", "#6E3843"], soft: "rgba(220,130,142,0.12)", fg: "#FFFFFF", ink: "#DE97A1" },
    slate: { solid: ["#465264", "#394353"], soft: "rgba(148,163,184,0.12)", fg: "#FFFFFF", ink: "#AEB9C8" },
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
  const [s] = useStored<{ theme?: "system" | "dark" | "light" }>(K.settings, {});
  const mode = s.theme === "dark" || s.theme === "light" ? s.theme : sys;
  return mode === "light" ? light : dark;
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

/** Radius by role, not one radius for everything. */
export const RADIUS = { plate: 6, control: 10, row: 12, panel: 14 } as const;

/** Tool families by hue. Older call sites pass these names to Tile's color. */
export const TOOL_COLORS: Record<string, HueKey> = {
  blue: "blue", indigo: "violet", teal: "green", green: "green", gold: "amber", orange: "amber", red: "rose", pink: "rose", slate: "slate", cyan: "cyan",
};
