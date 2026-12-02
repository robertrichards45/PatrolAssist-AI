import { useColorScheme } from "react-native";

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
  bg: "#0A1019",
  bgTop: "#0F1824",
  glow: "rgba(38,84,150,0.55)", // the blue wash at the top of every screen
  card: "#121C29",
  cardTop: "#152131",           // cards shade from cardTop to card
  cardAlt: "#1A2636",           // pressed / inset
  border: "#223043",
  hairline: "rgba(255,255,255,0.07)",
  highlight: "rgba(255,255,255,0.05)",
  text: "#EEF2F7",
  muted: "#8A98AC",
  faint: "#7E8CA0",             // ≥ 4.5:1 on every dark surface
  accent: "#F5A524",            // dash amber — fills
  accent2: "#E8891A",           // amber gradient end
  accentText: "#F5A524",
  onAccent: "#1B1206",
  accentSoft: "rgba(245,165,36,0.14)",
  gold: "#F5A524",
  goldSoft: "rgba(245,165,36,0.14)",
  info: "#6EA1FF",
  infoSoft: "rgba(110,161,255,0.14)",
  warn: "#F5A524",
  success: "#34D399",
  successSoft: "rgba(52,211,153,0.14)",
  danger: "#F87171",
  dangerSoft: "rgba(248,113,113,0.14)",
  shadow: "#000000",
  band: ["rgba(0,0,0,0)", "rgba(0,0,0,0)"] as [string, string], // no band at night: the glow does the job
  bandText: "#EEF2F7",
  bandMuted: "#8A98AC",
  tabBar: "rgba(16,24,38,0.94)",
  headerBg: "#182C4C",          // matches the top of the glow so the header melts into it
  statusBar: "light" as "light" | "dark",
  hues: {
    blue: { solid: ["#4FA3FF", "#1D5FE0"], soft: "rgba(79,163,255,0.16)", fg: "#FFFFFF", ink: "#7DB8FF" },
    violet: { solid: ["#8B7BFF", "#4B2FD6"], soft: "rgba(139,123,255,0.18)", fg: "#FFFFFF", ink: "#A99CFF" },
    green: { solid: ["#2FD9A0", "#0A8F6A"], soft: "rgba(47,217,160,0.16)", fg: "#FFFFFF", ink: "#5EE6B8" },
    cyan: { solid: ["#38BDF8", "#0284C7"], soft: "rgba(56,189,248,0.16)", fg: "#FFFFFF", ink: "#6CCFFA" },
    amber: { solid: ["#FFC24D", "#F07A16"], soft: "rgba(255,194,77,0.16)", fg: "#1B1206", ink: "#FFC24D" },
    rose: { solid: ["#FB7185", "#E11D48"], soft: "rgba(251,113,133,0.16)", fg: "#FFFFFF", ink: "#FD8A9B" },
    slate: { solid: ["#94A3B8", "#56657C"], soft: "rgba(148,163,184,0.16)", fg: "#FFFFFF", ink: "#B4C0D0" },
  } as Record<HueKey, Hue>,
};
export type HueKey = "blue" | "violet" | "green" | "cyan" | "amber" | "rose" | "slate";

const light: typeof dark = {
  scheme: "light",
  bg: "#F3F5F9",
  bgTop: "#F3F5F9",
  glow: "rgba(0,0,0,0)",
  card: "#FFFFFF",
  cardTop: "#FFFFFF",
  cardAlt: "#EEF3FA",
  border: "#E2E7EF",
  hairline: "#E6EAF0",
  highlight: "rgba(255,255,255,0)",
  text: "#0F1B2E",
  muted: "#5E6A7D",
  faint: "#66728A",             // ≥ 4.5:1 on white and on the page
  accent: "#F0A030",
  accent2: "#E8891A",
  accentText: "#A65A00",        // amber dark enough to read on white
  onAccent: "#1B1206",
  accentSoft: "rgba(232,137,26,0.12)",
  gold: "#A65A00",
  goldSoft: "rgba(232,137,26,0.12)",
  info: "#2F6FED",
  infoSoft: "#E8F0FF",
  warn: "#A65A00",
  success: "#0E8A5F",
  successSoft: "#E4F7EE",
  danger: "#C9362B",
  dangerSoft: "#FDECEA",
  shadow: "#0F1B2E",
  band: ["#13233B", "#0B1626"],
  bandText: "#FFFFFF",
  bandMuted: "#9FB0C8",
  tabBar: "rgba(255,255,255,0.97)",
  headerBg: "#F3F5F9",
  statusBar: "dark",
  hues: {
    blue: { solid: ["#4FA3FF", "#1D5FE0"], soft: "#E8F0FF", fg: "#FFFFFF", ink: "#1D5FE0" },
    violet: { solid: ["#8B7BFF", "#4B2FD6"], soft: "#F0ECFF", fg: "#FFFFFF", ink: "#5B3FE0" },
    green: { solid: ["#2FD9A0", "#0A8F6A"], soft: "#E2F7EF", fg: "#FFFFFF", ink: "#0A7F5E" },
    cyan: { solid: ["#38BDF8", "#0284C7"], soft: "#E1F4FC", fg: "#FFFFFF", ink: "#0270AC" },
    amber: { solid: ["#FFC24D", "#F07A16"], soft: "#FFF1DD", fg: "#1B1206", ink: "#A65A00" },
    rose: { solid: ["#FB7185", "#E11D48"], soft: "#FDECEF", fg: "#FFFFFF", ink: "#C81E43" },
    slate: { solid: ["#94A3B8", "#56657C"], soft: "#EEF1F5", fg: "#FFFFFF", ink: "#4B5B72" },
  },
};

/** Lift for cards and panels: a soft shadow in daylight, a hairline and top highlight at night. */
export function elevation(c: Palette, level: 1 | 2 = 1) {
  if (c.scheme === "dark") return { borderWidth: 1, borderColor: c.hairline, borderTopColor: "rgba(255,255,255,0.10)" };
  return {
    borderWidth: 0,
    shadowColor: c.shadow, shadowOpacity: level === 1 ? 0.07 : 0.13, shadowRadius: level === 1 ? 14 : 24, shadowOffset: { width: 0, height: level === 1 ? 6 : 12 },
    elevation: level === 1 ? 2 : 6,
  };
}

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
export const RADIUS = { plate: 8, control: 14, row: 16, panel: 20 } as const;

/** Tool families by hue. Older call sites pass these names to Tile's color. */
export const TOOL_COLORS: Record<string, HueKey> = {
  blue: "blue", indigo: "violet", teal: "green", green: "green", gold: "amber", orange: "amber", red: "rose", pink: "rose", slate: "slate", cyan: "cyan",
};
