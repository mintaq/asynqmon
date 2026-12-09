import { CSSProperties } from "react";
import { createTheme, Theme, ThemeOptions } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ThemePreference } from "../settings";
import { TaskState } from "../types/taskState";
import { StateTone, ThemeMode, tokens } from "./tokens";

declare module "@mui/material/styles" {
  interface Theme {
    shell: typeof tokens.shell;
  }
  interface ThemeOptions {
    shell?: typeof tokens.shell;
  }
  // App-specific palette entries that differ between light and dark mode.
  // The plain colours are usable as sx palette paths:
  // bgcolor: "background.sunken", borderColor: "borderStrong".
  interface TypeBackground {
    sunken: string;
  }
  interface Palette {
    borderStrong: string;
    accent: string;
    taskStates: Record<TaskState, StateTone>;
    chartSeries: string[];
    // The snackbar's colours: the text colour as background, so it reads as
    // transient in both modes without a shadow.
    inverse: { background: string; text: string; error: string };
  }
  interface PaletteOptions {
    borderStrong?: string;
    accent?: string;
    taskStates?: Record<TaskState, StateTone>;
    chartSeries?: string[];
    inverse?: { background: string; text: string; error: string };
  }
  // Mono text: task IDs and types, queue names, payloads, numbers in tables.
  // sx={{ typography: "mono" }}.
  interface TypographyVariants {
    mono: CSSProperties;
  }
  interface TypographyVariantsOptions {
    mono?: CSSProperties;
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    mono: true;
  }
}

const px = (n: number) => `${n / 16}rem`;

// Theme options built from the shared tokens.
function themeOptions(mode: ThemeMode): ThemeOptions {
  const m = tokens.modes[mode];
  const other = tokens.modes[mode === "dark" ? "light" : "dark"];
  const states = tokens.taskStates[mode];
  const t = tokens.typography;
  const focusRing = { outline: `2px solid ${m.accent}`, outlineOffset: 2 };
  return {
    palette: {
      mode,
      primary: { main: m.accentText },
      // Checkboxes and radios of the screens not yet redesigned ask for
      // secondary; there is one accent.
      secondary: { main: m.accentText },
      error: { main: m.error },
      warning: { main: states.retry.solid },
      info: { main: states.pending.solid },
      success: { main: states.completed.solid },
      background: { default: m.canvas, paper: m.surface, sunken: m.sunken },
      text: { primary: m.text, secondary: m.textMuted, disabled: m.textFaint },
      divider: m.border,
      borderStrong: m.borderStrong,
      accent: m.accent,
      taskStates: states,
      chartSeries: tokens.chartSeries[mode],
      inverse: { background: m.text, text: m.surface, error: other.error },
    },
    typography: {
      fontFamily: t.fontFamily,
      fontSize: t.fontSize,
      // Sizes in rem of a 16px root, so they don't scale with fontSize.
      h1: { ...t.h1, fontSize: px(t.h1.fontSize) },
      h2: { ...t.h2, fontSize: px(t.h2.fontSize) },
      h3: { ...t.h3, fontSize: px(t.h3.fontSize) },
      // The screens not yet redesigned still use h5, h6 and the subtitles.
      h4: { ...t.h2, fontSize: px(t.h2.fontSize) },
      h5: { ...t.h2, fontSize: px(t.h2.fontSize) },
      h6: { ...t.h3, fontSize: px(t.h3.fontSize) },
      subtitle1: { fontSize: px(t.fontSize), fontWeight: 500 },
      subtitle2: { fontSize: px(t.fontSize), fontWeight: 600 },
      body1: { fontSize: px(t.fontSize) },
      body2: { fontSize: px(t.fontSize) },
      caption: { fontSize: px(t.smallFontSize) },
      button: { fontSize: px(t.fontSize), fontWeight: 500, textTransform: "none" },
      mono: { fontFamily: t.monoFontFamily, fontSize: px(t.monoFontSize) },
    },
    spacing: tokens.spacing,
    shape: tokens.shape,
    breakpoints: { values: tokens.breakpoints },
    shell: tokens.shell,
    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          body: { ...theme.typography.body1, backgroundColor: m.canvas },
          "code, pre, kbd, samp": { fontFamily: t.monoFontFamily },
          // One focus ring for everything focusable. Inside a table it is
          // drawn inset, so the row doesn't clip it.
          "*:focus-visible": focusRing,
          "table :focus-visible, [role=table] :focus-visible": {
            outlineOffset: -2,
          },
        }),
      },
      MuiTypography: {
        defaultProps: { variantMapping: { mono: "span" } },
      },
      MuiButtonBase: {
        // The focus ring replaces the ripple.
        defaultProps: { disableRipple: true },
        styleOverrides: { root: { "&.Mui-focusVisible": focusRing } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
      },
      MuiPaper: {
        styleOverrides: {
          // In dark mode MUI's Paper lightens itself with a gradient that
          // grows with its elevation. The surfaces are flat.
          root: { backgroundImage: "none" },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: m.border, height: tokens.shell.density.row },
          head: {
            height: tokens.shell.density.head,
            color: m.textMuted,
            fontSize: px(t.smallFontSize),
            fontWeight: 500,
            backgroundColor: m.sunken,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: { tooltip: { fontSize: px(t.smallFontSize) } },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: tokens.shell.radius.dialog,
            border: `1px solid ${m.border}`,
            boxShadow: "none",
          },
        },
      },
    },
  };
}

export function createAppTheme(mode: ThemeMode): Theme {
  return createTheme(themeOptions(mode));
}

// Resolves the user's dark theme setting against the system preference.
export function useThemeMode(preference: ThemePreference): ThemeMode {
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  if (preference === ThemePreference.Always) return "dark";
  if (preference === ThemePreference.Never) return "light";
  return systemDark ? "dark" : "light";
}

export function isDarkTheme(theme: Theme): boolean {
  return theme.palette.mode === "dark";
}
