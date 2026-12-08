import { createTheme, Theme, ThemeOptions } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ThemePreference } from "../reducers/settingsReducer";
import { ThemeMode, tokens } from "./tokens";

export type { ThemeMode } from "./tokens";

declare module "@mui/material/styles" {
  interface Theme {
    shell: typeof tokens.shell;
  }
  interface ThemeOptions {
    shell?: typeof tokens.shell;
  }
}

// Theme options for the new MUI, built from the shared tokens.
export function themeOptions(mode: ThemeMode): ThemeOptions {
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
    },
    typography: tokens.typography,
    spacing: tokens.spacing,
    shape: tokens.shape,
    breakpoints: { values: tokens.breakpoints },
    shell: tokens.shell,
    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          // MUI v4's CssBaseline used body2 for the page text; the new one
          // uses body1.
          body: theme.typography.body2,
        }),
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

// Accepts a theme of either MUI version.
// TODO(#17): take only the new Theme once MUI v4 is gone.
export function isDarkTheme(
  theme: { palette: { mode: string } } | { palette: { type: string } }
): boolean {
  const palette = theme.palette;
  return ("mode" in palette ? palette.mode : palette.type) === "dark";
}
