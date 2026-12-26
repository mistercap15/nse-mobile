import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme, type TextStyle } from "react-native";
import { useAppStore } from "./store";

// ─────────────────────────────────────────────────────────────────────────────
// BullDesk Flagship Redesign (v2) tokens.
//
// Dark is Smoked Obsidian: velvety OLED ground, layered surfaces, specular
// hairlines, jewel semantic fills. Light is Warm Porcelain: alabaster ground,
// pure white floating cards, whisper-soft shadows, charcoal ink.
//
// Convention: cards use `card` on `border`, up = green, down = red,
// warnings/Watch = amber, links = accent. Never hardcode a colour in a screen.
// `brand` is the emblem fill only — #292177 is too dark to read as body text.
// ─────────────────────────────────────────────────────────────────────────────

export const DarkColors = {
  bg:      "#07090F",
  bgDeep:  "#04060A",
  surface: "#0E121C",
  card:    "#121723",
  cardElevated: "#181F2F",
  specular: "rgba(255,255,255,0.09)",
  border:  "rgba(255,255,255,0.075)",
  borderStrong: "rgba(255,255,255,0.14)",
  text:    "#F6F8FC",
  dim:     "#6E7B94",
  soft:    "#A8B3C7",
  muted:   "#181F2F",
  accent:  "#6366F1",
  green:   "#22C55E",
  red:     "#F43F5E",
  amber:   "#FBBF24",
  purple:  "#A5B4FC",
  brand:   "#292177",
  onBrand: "#FFFFFF",
  brandGlow: "rgba(99,102,241,0.34)",
  brandSoft: "rgba(99,102,241,0.16)",
  brandInk: "#A5B4FC",
  bullBright: "#34D399",
  bullBg: "rgba(34,197,94,0.13)",
  bullBorder: "rgba(52,211,153,0.30)",
  bearBright: "#FB7185",
  bearBg: "rgba(244,63,94,0.13)",
  bearBorder: "rgba(251,113,133,0.30)",
  amberBg: "rgba(251,191,36,0.13)",
  amberBorder: "rgba(251,191,36,0.28)",
  dockBg: "rgba(16,21,33,0.92)",
  dockBorder: "rgba(255,255,255,0.12)",

  greenBg:  "rgba(34,197,94,0.13)",
  redBg:    "rgba(244,63,94,0.13)",
  accentBg: "rgba(99,102,241,0.16)",
  purpleBg: "rgba(165,180,252,0.14)",
};

export const LightColors: typeof DarkColors = {
  bg:      "#F6F5F1",
  bgDeep:  "#ECEAE3",
  surface: "#EEEDE7",
  card:    "#FFFFFF",
  cardElevated: "#FFFFFF",
  specular: "rgba(255,255,255,0.95)",
  border:  "rgba(15,23,42,0.075)",
  borderStrong: "rgba(15,23,42,0.14)",
  text:    "#111827",
  dim:     "#6B7280",
  soft:    "#4B5563",
  muted:   "#EEEDE7",
  accent:  "#4338CA",
  green:   "#15803D",
  red:     "#DC2626",
  amber:   "#B45309",
  purple:  "#3730A3",
  brand:   "#292177",
  onBrand: "#FFFFFF",
  brandGlow: "rgba(67,56,202,0.22)",
  brandSoft: "rgba(67,56,202,0.09)",
  brandInk: "#3730A3",
  bullBright: "#16A34A",
  bullBg: "rgba(21,128,61,0.09)",
  bullBorder: "rgba(21,128,61,0.22)",
  bearBright: "#E11D48",
  bearBg: "rgba(220,38,38,0.09)",
  bearBorder: "rgba(220,38,38,0.22)",
  amberBg: "rgba(180,83,9,0.09)",
  amberBorder: "rgba(180,83,9,0.22)",
  dockBg: "rgba(255,255,255,0.92)",
  dockBorder: "rgba(15,23,42,0.09)",

  greenBg:  "rgba(21,128,61,0.09)",
  redBg:    "rgba(220,38,38,0.09)",
  accentBg: "rgba(67,56,202,0.09)",
  purpleBg: "rgba(55,48,163,0.09)",
};

export type AppColors = typeof DarkColors;

export type MoodKey = "extreme_greed" | "greed" | "neutral" | "fear" | "extreme_fear";

export interface MoodAtmosphere {
  key: MoodKey;
  label: string;
  accent: string;
  accentSoft: string;
  darkGlow: string;
  lightGlow: string;
  darkTop: string;
  darkMid: string;
  darkBase: string;
  lightTop: string;
  lightMid: string;
  lightBase: string;
  darkBorder: string;
  lightBorder: string;
  darkText: string;
  lightText: string;
}

/** Five adaptive Market Mood atmospheres from the v2 spec. */
export const MOODS: Record<MoodKey, MoodAtmosphere> = {
  extreme_greed: {
    key: "extreme_greed",
    label: "Extreme Greed",
    accent: "#10B981",
    accentSoft: "rgba(16,185,129,0.22)",
    darkGlow: "#10B981",
    lightGlow: "#10B981",
    darkTop: "rgba(16,185,129,0.34)",
    darkMid: "rgba(16,185,129,0.08)",
    darkBase: "#121723",
    lightTop: "#BBF7D0",
    lightMid: "#ECFDF5",
    lightBase: "#FFFFFF",
    darkBorder: "rgba(52,211,153,0.32)",
    lightBorder: "rgba(16,185,129,0.22)",
    darkText: "#34D399",
    lightText: "#047857",
  },
  greed: {
    key: "greed",
    label: "Greed",
    accent: "#14B8A6",
    accentSoft: "rgba(20,184,166,0.22)",
    darkGlow: "#14B8A6",
    lightGlow: "#14B8A6",
    darkTop: "rgba(20,184,166,0.30)",
    darkMid: "rgba(20,184,166,0.07)",
    darkBase: "#121723",
    lightTop: "#99F6E4",
    lightMid: "#F0FDFA",
    lightBase: "#FFFFFF",
    darkBorder: "rgba(45,212,191,0.30)",
    lightBorder: "rgba(13,148,136,0.22)",
    darkText: "#2DD4BF",
    lightText: "#0F766E",
  },
  neutral: {
    key: "neutral",
    label: "Neutral",
    accent: "#6366F1",
    accentSoft: "rgba(99,102,241,0.24)",
    darkGlow: "#6366F1",
    lightGlow: "#6366F1",
    darkTop: "rgba(99,102,241,0.34)",
    darkMid: "rgba(99,102,241,0.08)",
    darkBase: "#121723",
    lightTop: "#C7D2FE",
    lightMid: "#EEF2FF",
    lightBase: "#FFFFFF",
    darkBorder: "rgba(129,140,248,0.34)",
    lightBorder: "rgba(79,70,229,0.22)",
    darkText: "#A5B4FC",
    lightText: "#3730A3",
  },
  fear: {
    key: "fear",
    label: "Fear",
    accent: "#F59E0B",
    accentSoft: "rgba(245,158,11,0.22)",
    darkGlow: "#F59E0B",
    lightGlow: "#F59E0B",
    darkTop: "rgba(245,158,11,0.30)",
    darkMid: "rgba(245,158,11,0.07)",
    darkBase: "#121723",
    lightTop: "#FDE68A",
    lightMid: "#FFFBEB",
    lightBase: "#FFFFFF",
    darkBorder: "rgba(251,191,36,0.32)",
    lightBorder: "rgba(217,119,6,0.22)",
    darkText: "#FBBF24",
    lightText: "#B45309",
  },
  extreme_fear: {
    key: "extreme_fear",
    label: "Extreme Fear",
    accent: "#F43F5E",
    accentSoft: "rgba(244,63,94,0.24)",
    darkGlow: "#F43F5E",
    lightGlow: "#F43F5E",
    darkTop: "rgba(244,63,94,0.34)",
    darkMid: "rgba(244,63,94,0.08)",
    darkBase: "#121723",
    lightTop: "#FECDD3",
    lightMid: "#FFF1F2",
    lightBase: "#FFFFFF",
    darkBorder: "rgba(251,113,133,0.34)",
    lightBorder: "rgba(225,29,72,0.22)",
    darkText: "#FB7185",
    lightText: "#BE123C",
  },
};

const LABEL_TO_MOOD: Record<string, MoodKey> = {
  "Extreme Greed": "extreme_greed",
  Greed: "greed",
  Neutral: "neutral",
  Fear: "fear",
  "Extreme Fear": "extreme_fear",
};

export function moodFromLabel(label: string | null | undefined): MoodAtmosphere | null {
  if (!label) return null;
  const key = LABEL_TO_MOOD[label];
  return key ? MOODS[key] : null;
}

export function useIsDark(): boolean {
  const mode = useAppStore((s) => s.themeMode);
  const system = useColorScheme();
  if (mode === "system") return system !== "light";
  return mode === "dark";
}

export function useColors(): AppColors {
  return useIsDark() ? DarkColors : LightColors;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

export const Spacing = { xs: 4, sm: 8, md: 14, lg: 20, xl: 28, xxl: 40 };

export const Radius = { sm: 8, md: 12, lg: 18, xl: 24, xxl: 32, full: 999 };

export const Type = {
  display: { fontSize: 30, fontWeight: "800", letterSpacing: -0.6 },
  title:   { fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  heading: { fontSize: 15, fontWeight: "700", letterSpacing: -0.1 },
  body:    { fontSize: 13, fontWeight: "500" },
  small:   { fontSize: 11, fontWeight: "500" },
  micro:   { fontSize: 9.5, fontWeight: "600", letterSpacing: 0.5 },
  numeric: { fontVariant: ["tabular-nums"] } as TextStyle,
};

export function elevation(isDark: boolean, level: 1 | 2 | 3 = 1, tint?: string) {
  const spec = {
    1: { radius: 12, y: 4, light: 0.06, dark: 0.42 },
    2: { radius: 18, y: 8, light: 0.08, dark: 0.50 },
    3: { radius: 28, y: 14, light: 0.12, dark: 0.58 },
  }[level];
  const tinted = Boolean(tint) && isDark;
  return {
    shadowColor: tinted ? (tint as string) : isDark ? "#000" : "#0F172A",
    shadowOffset: { width: 0, height: spec.y },
    shadowRadius: tinted ? spec.radius * 1.3 : spec.radius,
    shadowOpacity: tinted ? spec.dark * 0.55 : isDark ? spec.dark : spec.light,
    elevation: level * 3,
  };
}

/** Hairline that reads as a specular highlight on dark, a quiet edge on light. */
export function hairline(c: AppColors, isDark: boolean): string {
  return isDark ? c.specular : c.border;
}

export function surfaceGradient(c: AppColors, isDark: boolean): [string, string] {
  return isDark ? [c.cardElevated, c.card] : [c.card, c.card];
}

export function tintGradient(hex: string, isDark: boolean): [string, string] {
  const a = isDark ? [0.22, 0.06] : [0.14, 0.04];
  const rgb = hexToRgb(hex);
  return [`rgba(${rgb},${a[0]})`, `rgba(${rgb},${a[1]})`];
}

export function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Floating tab bar sits over the content, so every scroll view needs to clear it. */
export const TAB_BAR_CLEARANCE = 112;

export function tierColor(c: AppColors, tier?: string | null): string {
  switch ((tier || "").toUpperCase()) {
    case "PRIME":  return c.green;
    case "STRONG": return c.accent;
    case "WATCH":  return c.amber;
    default:       return c.dim;
  }
}

export function gradeColor(c: AppColors, grade?: string | null): string {
  switch (grade) {
    case "A+": return c.green;
    case "A":  return c.accent;
    case "B":  return c.amber;
    default:   return c.dim;
  }
}

export function signalColor(c: AppColors, winRate: number): string {
  if (winRate >= 93) return c.green;
  if (winRate >= 80) return c.accent;
  if (winRate >= 65) return c.amber;
  if (winRate >= 50) return c.soft;
  return c.red;
}

export function deltaColor(c: AppColors, n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return c.dim;
  if (n > 0) return c.bullBright;
  if (n < 0) return c.bearBright;
  return c.soft;
}
