// Design tokens: the one source of colours, fonts, radii, spacing and
// breakpoints for the UI. Both MUI themes are built from these values (the new
// MUI theme in ./index.ts, the MUI v4 theme in ./v4Bridge.tsx), so a v4
// component and a new one on the same screen look the same.
//
// Where MUI v4 and the new MUI have different defaults (status colours, greys,
// dark backgrounds, breakpoints), the v4 value is written out here so the look
// does not change while the two run side by side.

export type ThemeMode = "light" | "dark";

interface ColorTokens {
  light: string;
  main: string;
  dark: string;
  contrastText?: string;
}

interface ModeTokens {
  background: { default: string; paper: string };
  text: { primary: string; secondary: string; disabled: string };
}

export const tokens = {
  palette: {
    // From https://htmlcolors.com/palette/31/stripe. The light, dark and
    // contrast variants are derived by MUI (tonalOffset, contrastThreshold).
    primary: "#4379FF",
    secondary: "#97FBD1",
    error: { light: "#e57373", main: "#f44336", dark: "#d32f2f" } as ColorTokens,
    warning: {
      light: "#ffb74d",
      main: "#ff9800",
      dark: "#f57c00",
      contrastText: "rgba(0, 0, 0, 0.87)",
    } as ColorTokens,
    info: { light: "#64b5f6", main: "#2196f3", dark: "#1976d2" } as ColorTokens,
    success: {
      light: "#81c784",
      main: "#4caf50",
      dark: "#388e3c",
      contrastText: "rgba(0, 0, 0, 0.87)",
    } as ColorTokens,
    // Only the accent greys differ between MUI versions; 50-900 are the same.
    grey: { A100: "#d5d5d5", A200: "#aaaaaa", A400: "#303030", A700: "#616161" },
    modes: {
      light: {
        background: { default: "#f5f7f9", paper: "#fff" },
        text: {
          primary: "rgba(0, 0, 0, 0.87)",
          secondary: "rgba(0, 0, 0, 0.54)",
          disabled: "rgba(0, 0, 0, 0.38)",
        },
      },
      dark: {
        // background.default was never set per mode, so the light value
        // applied in dark mode too. Kept as is; the app paints over it with
        // background.paper.
        background: { default: "#f5f7f9", paper: "#424242" },
        text: {
          primary: "#fff",
          secondary: "rgba(255, 255, 255, 0.7)",
          disabled: "rgba(255, 255, 255, 0.5)",
        },
      },
    } as Record<ThemeMode, ModeTokens>,
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    fontSize: 14,
  },
  spacing: 8,
  shape: {
    borderRadius: 4,
  },
  breakpoints: { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 },
  // App-specific values that are not part of MUI's theme. Exposed on the new
  // MUI theme as theme.shell.
  shell: {
    drawerWidth: 220,
    // Right-hand corners of the navigation items in the drawer.
    navItemRadius: 24,
  },
};
