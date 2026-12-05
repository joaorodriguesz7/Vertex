/**
 * VERTEX — Semantic Design Tokens (Editorial Precision)
 * Fonte de verdade: docs/DESIGN_SYSTEM.md
 */
export const VERTEX_TOKENS = {
  light: {
    bg: "#F5F5F7",
    surface: "#FFFFFF",
    surfaceMuted: "#EDEFF3",
    fg: "#111318",
    fgSecondary: "#3D4E68",
    fgMuted: "#526B8D",
    borderSubtle: "#D9DEE7",
    borderControl: "#76859A",
    action: "#0066CC",
    actionFg: "#FFFFFF",
    focus: "#0066CC",
    success: "#176B46",
    warning: "#8A4B00",
    danger: "#B42318",
    graphBg: "#0F172A",
  },
  dark: {
    bg: "#111318",
    surface: "#19212E",
    surfaceMuted: "#202B3B",
    fg: "#F5F5F7",
    fgSecondary: "#C8D0DB",
    fgMuted: "#A8B9D3",
    borderSubtle: "#3D4E68",
    borderControl: "#76859A",
    action: "#8EB7FF",
    actionFg: "#111318",
    focus: "#8EB7FF",
    success: "#80D6AA",
    warning: "#F1C27A",
    danger: "#FFB4AB",
    graphBg: "#0F172A",
  },
  steel: {
    100: "#A8B9D3",
    200: "#8EA6C7",
    300: "#6F89AF",
    400: "#526B8D",
    500: "#3D4E68",
    600: "#26364D",
    700: "#14233A",
  },
} as const;

export const VERTEX_BRAND = {
  name: "VERTEX",
  slogan: "Onde tudo converge.",
  logoStatus: "provisional-wordmark" as const,
} as const;
