// Design tokens: the one source of colours, fonts, radii, spacing and
// breakpoints for the UI. The MUI theme in ./index.ts is built from them.
//
// Where MUI v4 and the current MUI have different defaults (status colours,
// greys, dark backgrounds, breakpoints), the v4 value is written out here so
// the UI still looks like upstream v0.7.2.

export type ThemeMode = "light" | "dark";

interface ColorTokens {
  light: string;
  main: string;
  dark: string;
  contrastText?: string;
}

interface ModeTokens {
  // subtle: the shaded surface behind count badges, the split button and the
  // breadcrumb chips (and the search box in dark mode). background.default in
  // light mode, grey.A400 in dark mode.
  background: { default: string; paper: string; subtle: string };
  text: { primary: string; secondary: string; disabled: string };
  // Border of outlined controls (MUI v4's outlined Chip).
  outlinedBorder: string;
}

// Only the accent greys differ between MUI versions; 50-900 are the same.
const grey = {
  A100: "#d5d5d5",
  A200: "#aaaaaa",
  A400: "#303030",
  A700: "#616161",
};
const backgroundDefault = "#f5f7f9";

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
    grey,
    modes: {
      light: {
        background: {
          default: backgroundDefault,
          paper: "#fff",
          subtle: backgroundDefault,
        },
        text: {
          primary: "rgba(0, 0, 0, 0.87)",
          secondary: "rgba(0, 0, 0, 0.54)",
          disabled: "rgba(0, 0, 0, 0.38)",
        },
        outlinedBorder: "rgba(0, 0, 0, 0.23)",
      },
      dark: {
        // background.default was never set per mode, so the light value
        // applied in dark mode too. Kept as is; the app paints over it with
        // background.paper.
        background: {
          default: backgroundDefault,
          paper: "#424242",
          subtle: grey.A400,
        },
        text: {
          primary: "#fff",
          secondary: "rgba(255, 255, 255, 0.7)",
          disabled: "rgba(255, 255, 255, 0.5)",
        },
        outlinedBorder: "rgba(255, 255, 255, 0.23)",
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
  // App-specific values that are not part of MUI's theme and are the same in
  // light and dark mode. Exposed on the theme as theme.shell. Radii are in px.
  shell: {
    drawerWidth: 220,
    // Right-hand corners of the navigation items in the drawer.
    navItemRadius: 24,
    // Count badges in the task state chips and the group selector.
    countBadgeRadius: 10,
    // Search-by-ID box above the task tables.
    searchRadius: 18,
    // Group selector input on the aggregating tab.
    groupSelectRadius: 20,
    // Light tooltip for longer help texts (components/Tooltip.tsx).
    lightTooltip: {
      background: "#f5f5f9",
      text: "rgba(0, 0, 0, 0.87)",
      border: "#dadde9",
    },
    // Warning icon next to a failed Prometheus query on the Metrics page.
    metricsWarning: "#ff6700",
    chart: {
      // Queue Size chart on the dashboard: one bar segment per task state.
      taskStates: {
        active: "#1967d2",
        pending: "#669df6",
        aggregating: "#e69138",
        scheduled: "#fdd663",
        retry: "#f666a9",
        archived: "#ac4776",
        completed: "#4bb543",
      },
      // Metrics page charts: one line per queue, assigned in order.
      lines: ["#2085ec", "#72b4eb", "#0a417a", "#8464a0", "#cea9bc", "#323232"],
    },
  },
};
