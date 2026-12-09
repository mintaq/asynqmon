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
    textFaint: "#a1a1aa",
    accent: "#2f80ed",
  },
  dark: {
    canvas: "#09090b",
    surface: "#111113",
    sunken: "#18181b",
    border: "#27272a",
    borderStrong: "#3f3f46",
    text: "#fafafa",
    textMuted: "#a1a1aa",
    textFaint: "#71717a",
    accent: "#5b9cf5",
  },
} as const;

export type ProtoTokens = (typeof neutral)[ProtoMode];

export function protoTokens(mode: ProtoMode): ProtoTokens {
  return neutral[mode];
}

export function createProtoTheme(mode: ProtoMode): Theme {
  const t = neutral[mode];
  return createTheme({
    palette: {
      mode,
      primary: { main: t.accent },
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
