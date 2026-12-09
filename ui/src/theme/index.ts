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
  // Micro text (11px): section labels, badges, counts, chart ticks.
  // sx={{ typography: "micro" }}; with mono, fontSize: "micro.fontSize"
  // isn't a path, so read theme.typography.micro.fontSize.
  interface TypographyVariants {
    mono: CSSProperties;
    micro: CSSProperties;
  }
  interface TypographyVariantsOptions {
    mono?: CSSProperties;
    micro?: CSSProperties;
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    mono: true;
    micro: true;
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
      // There is one accent: anything that asks for secondary gets it too.
      secondary: { main: m.accentText },
      error: { main: m.error },
      // The design has one status colour, error. The task-state hues are
      // for state data only, so MUI's other status colours are neutral (a
      // warning is an error), never a state's.
      warning: { main: m.error },
      info: { main: m.accentText },
      success: { main: m.text },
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
      // Every size in rem of a 16px root, at the px the design states. MUI
      // scales theme.typography.pxToRem (its own components' sizes too) by
      // fontSize / 14, so fontSize stays at MUI's 14 and the 13px base text
      // is set on body1, body2 and button below. A fontSize of 13 shrank
      // every pxToRem size by 13/14.
      fontSize: 14,
      h1: { ...t.h1, fontSize: px(t.h1.fontSize) },
      h2: { ...t.h2, fontSize: px(t.h2.fontSize) },
      h3: { ...t.h3, fontSize: px(t.h3.fontSize) },
      // Nothing asks for h4–h6 or the subtitles; they follow the scale.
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
      micro: { fontSize: px(t.microFontSize) },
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
          // An element too small to hold an inset ring (a segment of the
          // state distribution bar) keeps it outside, above its neighbours.
          "[data-focus-ring=outside]:focus-visible": {
            outlineOffset: 2,
            position: "relative",
            zIndex: 1,
          },
        }),
      },
      MuiTypography: {
        defaultProps: { variantMapping: { mono: "span", micro: "span" } },
      },
      MuiButtonBase: {
        // The focus ring replaces the ripple.
        defaultProps: { disableRipple: true },
        styleOverrides: { root: { "&.Mui-focusVisible": focusRing } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
      },
      MuiInputBase: {
        styleOverrides: {
          // A text box shows the ring around the whole box (its border,
          // icons and hints), not around the bare input inside it.
          root: {
            "&:has(input:focus-visible)": focusRing,
            "& input:focus-visible": { outline: "none" },
          },
        },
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

// sx values from the shell tokens, for sizes MUI's theme has no key for:
// sx={{ fontSize: iconSize("md"), borderRadius: radius("bar") }}.
export const iconSize =
  (size: keyof typeof tokens.shell.iconSize) => (theme: Theme) =>
    theme.shell.iconSize[size];
export const radius =
  (name: keyof typeof tokens.shell.radius) => (theme: Theme) =>
    `${theme.shell.radius[name]}px`;
// The micro text size, where another variant (mono) sets the font:
// sx={{ typography: "mono", fontSize: microFontSize }}.
export const microFontSize = (theme: Theme) => theme.typography.micro.fontSize;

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
