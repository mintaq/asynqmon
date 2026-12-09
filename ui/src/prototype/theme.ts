// PROTOTYPE (#29), throwaway: the redesign direction agreed in #5, as one
// MUI theme every variant shares. Variants disagree about layout, not about
// these tokens: a neutral background, one accent, borders instead of shadows,
// dense tables, Inter for text, a mono font for IDs, payloads and queue names.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { createTheme, Theme } from "@mui/material/styles";

export type ProtoMode = "light" | "dark";

export const sansFont =
  '"Inter Variable", ui-sans-serif, system-ui, -apple-system, sans-serif';
export const monoFont =
  '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace';

// Neutral greys (zinc) and the logo's blue as the single accent.
const neutral = {
  light: {
    canvas: "#fafafa", // page background
    surface: "#ffffff", // panels, tables
    sunken: "#f4f4f5", // table header, code blocks, hover
    border: "#e4e4e7",
    borderStrong: "#d4d4d8",
    text: "#18181b",
    textMuted: "#71717a",
    textFaint: "#a1a1aa", // separators and disabled controls only (2.56:1)
    accent: "#2f80ed", // logo, 2px indicators, focus ring (3.87:1: not text)
    accentText: "#1f6fd6", // links, primary buttons, accent text (4.88:1)
    error: "#dc2626", // red-600, 4.83:1 on surface
  },
  dark: {
    canvas: "#09090b",
    surface: "#111113",
    sunken: "#18181b",
    border: "#27272a",
    borderStrong: "#3f3f46",
    text: "#fafafa",
    textMuted: "#a1a1aa",
    textFaint: "#71717a", // separators and disabled controls only (3.9:1)
    accent: "#5b9cf5", // 6.75:1 on surface: indicator and text alike
    accentText: "#5b9cf5",
    error: "#f87171", // red-400, 6.82:1 on surface
  },
} as const;

export type ProtoTokens = (typeof neutral)[ProtoMode];

// Chart series colours, one per queue (an exception to the one-accent rule
// for chart series only). Same hue order in both modes, each at least 3:1 on
// the surface (light 3.09-6.29, dark 6.82-12.66) and none the accent blue:
// indigo/violet, amber, teal, fuchsia, rose, lime, sky, stone.
const series = {
  light: ["#4f46e5", "#d97706", "#0d9488", "#c026d3", "#e11d48", "#65a30d", "#0284c7", "#78716c"],
  dark: ["#a78bfa", "#fbbf24", "#2dd4bf", "#e879f9", "#fb7185", "#a3e635", "#38bdf8", "#d6d3d1"],
} as const;

export function seriesColors(mode: ProtoMode): readonly string[] {
  return series[mode];
}

// seriesColor gives a queue the same colour on every chart and every load:
// its index among the sorted queue names.
export function seriesColor(name: string, allNames: string[], mode: ProtoMode): string {
  const sorted = [...allNames].sort();
  const i = Math.max(0, sorted.indexOf(name));
  return series[mode][i % series[mode].length];
}

export function protoTokens(mode: ProtoMode): ProtoTokens {
  return neutral[mode];
}

export function createProtoTheme(mode: ProtoMode): Theme {
  const t = neutral[mode];
  return createTheme({
    palette: {
      mode,
      primary: { main: t.accentText },
      error: { main: t.error },
      background: { default: t.canvas, paper: t.surface },
      text: { primary: t.text, secondary: t.textMuted, disabled: t.textFaint },
      divider: t.border,
    },
    typography: {
      fontFamily: sansFont,
      fontSize: 13,
      h1: { fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" },
      h2: { fontSize: 18, fontWeight: 600, letterSpacing: "-0.01em" },
      h3: { fontSize: 15, fontWeight: 600 },
      button: { textTransform: "none", fontWeight: 500 },
    },
    shape: { borderRadius: 6 },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: t.canvas, fontSize: 13 },
          "code, pre, kbd": { fontFamily: monoFont },
          // One focus ring for everything focusable; inset inside tables so
          // it isn't clipped by the row.
          ":focus-visible": { outline: `2px solid ${t.accent}`, outlineOffset: 2 },
          "[role=table] :focus-visible, [role=row]:focus-visible": { outlineOffset: -2 },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0, variant: "outlined" },
        styleOverrides: { root: { backgroundImage: "none" } },
      },
      MuiButton: { defaultProps: { disableElevation: true, size: "small" } },
      MuiTableCell: {
        defaultProps: { size: "small" },
        styleOverrides: {
          root: { borderColor: t.border, fontSize: 13 },
          head: {
            color: t.textMuted,
            fontWeight: 500,
            fontSize: 12,
            backgroundColor: t.sunken,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: { tooltip: { fontSize: 12 } },
      },
    },
  });
}
