import {
  alpha,
  createTheme,
  darken,
  lighten,
  Theme,
  ThemeOptions,
} from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ThemePreference } from "../reducers/settingsReducer";
import { ThemeMode, tokens } from "./tokens";

declare module "@mui/material/styles" {
  interface Theme {
    shell: typeof tokens.shell;
  }
  interface ThemeOptions {
    shell?: typeof tokens.shell;
  }
  // App-specific palette entries that differ between light and dark mode
  // (see tokens.palette.modes). Usable as sx palette paths:
  // bgcolor: "background.subtle", borderColor: "outlinedBorder".
  interface TypeBackground {
    subtle: string;
  }
  interface Palette {
    outlinedBorder: string;
  }
  interface PaletteOptions {
    outlinedBorder?: string;
  }
}

// Theme options built from the shared tokens.
function themeOptions(mode: ThemeMode): ThemeOptions {
  const { palette } = tokens;
  return {
    palette: {
      mode,
      primary: { main: palette.primary },
      secondary: { main: palette.secondary },
      error: palette.error,
      warning: palette.warning,
      info: palette.info,
      success: palette.success,
      grey: palette.grey,
      background: palette.modes[mode].background,
      text: palette.modes[mode].text,
      outlinedBorder: palette.modes[mode].outlinedBorder,
    },
    typography: tokens.typography,
    spacing: tokens.spacing,
    shape: tokens.shape,
    breakpoints: { values: tokens.breakpoints },
    shell: tokens.shell,
    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          // MUI v4's CssBaseline used body2 for the page text; MUI 9's
          // uses body1.
          body: theme.typography.body2,
        }),
      },
      MuiPaper: {
        styleOverrides: {
          // In dark mode MUI 9's Paper lightens itself with a gradient that
          // grows with its elevation (menus, popovers, dialogs, snackbars).
          // MUI v4 painted every Paper in background.paper.
          root: { backgroundImage: "none" },
        },
      },
      MuiAlert: {
        styleOverrides: {
          // MUI v4's standard Alert took its text and background colours from
          // palette[severity].main, MUI 9's takes them from .light (paler).
          standard: ({ ownerState, theme }) => {
            const severity =
              ownerState.color ?? ownerState.severity ?? "success";
            const main = theme.palette[severity].main;
            const dark = theme.palette.mode === "dark";
            return {
              color: dark ? lighten(main, 0.6) : darken(main, 0.6),
              backgroundColor: dark ? darken(main, 0.9) : lighten(main, 0.9),
            };
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          // MUI v4's small IconButton had 3px of padding, MUI 9's has 5px.
          sizeSmall: { padding: 3 },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          // MUI v4's tooltip: 10px text with a 1.4em line height and a
          // slightly more transparent background. MUI 9 uses 11px, the
          // inherited line height and 92% opacity.
          tooltip: ({ theme }) => ({
            fontSize: theme.typography.pxToRem(10),
            lineHeight: "1.4em",
            backgroundColor: alpha(theme.palette.grey[700], 0.9),
          }),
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
