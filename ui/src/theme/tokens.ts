// Design tokens: the one source of colours, fonts, radii, spacing and
// densities for the UI. The MUI theme in ./index.ts is built from them; no
// component writes a colour of its own.
//
// The values are the redesign approved for step 2 of #5 (variant A
// "Console" of the #29 prototype): zinc neutrals, one blue accent, borders
// instead of shadows, a fixed hue per task state, dense tables.

import { TaskState } from "../types/taskState";

export type ThemeMode = "light" | "dark";

export interface ModeTokens {
  canvas: string; // page background
  surface: string; // panels, tables, sidebar
  sunken: string; // table header, code blocks, hover
  border: string;
  borderStrong: string;
  text: string;
  // Every text that carries information, other than the main text.
  textMuted: string;
  // Separators and disabled controls only: below 4.5:1, never for text that
  // must be read.
  textFaint: string;
  // Logo, 2px indicators (selected nav item, selected row), focus ring.
  accent: string;
  // Links and primary buttons: the accent darkened to reach 4.5:1 on white.
  accentText: string;
  // Error counts, delete buttons, the Last error block.
  error: string;
}

// StateTone is one task state's colours in one mode: the chip (background,
// border, text) and the solid colour of its dots, bars and chart segments.
export interface StateTone {
  bg: string;
  border: string;
  fg: string;
  solid: string;
}

// Tailwind steps of the hues the task states use: 50/200/600/700 in light
// mode (chip bg, border, solid, text), 950/800/400/300 in dark mode.
type HueSteps = readonly [bg: string, border: string, solid: string, fg: string];
const hues = {
  indigo: {
    light: ["#eef2ff", "#c7d2fe", "#4f46e5", "#4338ca"],
    dark: ["#1e1b4b", "#3730a3", "#818cf8", "#a5b4fc"],
  },
  sky: {
    light: ["#f0f9ff", "#bae6fd", "#0284c7", "#0369a1"],
    dark: ["#082f49", "#075985", "#38bdf8", "#7dd3fc"],
  },
  teal: {
    light: ["#f0fdfa", "#99f6e4", "#0d9488", "#0f766e"],
    dark: ["#042f2e", "#115e59", "#2dd4bf", "#5eead4"],
  },
  fuchsia: {
    light: ["#fdf4ff", "#f5d0fe", "#c026d3", "#a21caf"],
    dark: ["#4a044e", "#86198f", "#e879f9", "#f0abfc"],
  },
  amber: {
    light: ["#fffbeb", "#fde68a", "#d97706", "#b45309"],
    dark: ["#451a03", "#92400e", "#fbbf24", "#fcd34d"],
  },
  rose: {
    light: ["#fff1f2", "#fecdd3", "#e11d48", "#be123c"],
    dark: ["#4c0519", "#9f1239", "#fb7185", "#fda4af"],
  },
  emerald: {
    light: ["#ecfdf5", "#a7f3d0", "#059669", "#047857"],
    dark: ["#022c22", "#065f46", "#34d399", "#6ee7b7"],
  },
} satisfies Record<string, Record<ThemeMode, HueSteps>>;

// The hue of each task state, the same on every chip, bar and chart. None is
// the accent blue, which stays for links, selection and primary buttons.
// retry (amber) and archived (rose) are the two an operator scans for; rose
// rather than red, so archived never reads as the error colour.
const stateHue: Record<TaskState, keyof typeof hues> = {
  active: "indigo",
  pending: "sky",
  aggregating: "teal",
  scheduled: "fuchsia",
  retry: "amber",
  archived: "rose",
  completed: "emerald",
};

function stateTones(mode: ThemeMode): Record<TaskState, StateTone> {
  const entries = Object.entries(stateHue).map(([state, hue]) => {
    const [bg, border, solid, fg] = hues[hue][mode];
    return [state, { bg, border, fg, solid }];
  });
  return Object.fromEntries(entries) as Record<TaskState, StateTone>;
}

export const tokens = {
  modes: {
    light: {
      canvas: "#fafafa",
      surface: "#ffffff",
      sunken: "#f4f4f5",
      border: "#e4e4e7",
      borderStrong: "#d4d4d8",
      text: "#18181b",
      textMuted: "#71717a",
      textFaint: "#a1a1aa",
      accent: "#2f80ed",
      accentText: "#1f6fd6",
      error: "#dc2626",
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
      accentText: "#5b9cf5",
      error: "#f87171",
    },
  } satisfies Record<ThemeMode, ModeTokens>,
  taskStates: {
    light: stateTones("light"),
    dark: stateTones("dark"),
  },
  // Metrics charts: one line per queue, assigned in sorted queue-name order.
  // The one exception to "one accent", for chart lines only. Same hue order
  // in both modes (violet, amber, teal, fuchsia, rose, lime, sky, stone).
  chartSeries: {
    light: [
      "#4f46e5",
      "#d97706",
      "#0d9488",
      "#c026d3",
      "#e11d48",
      "#65a30d",
      "#0284c7",
      "#78716c",
    ],
    dark: [
      "#a78bfa",
      "#fbbf24",
      "#2dd4bf",
      "#e879f9",
      "#fb7185",
      "#a3e635",
      "#38bdf8",
      "#d6d3d1",
    ],
  } satisfies Record<ThemeMode, string[]>,
  typography: {
    fontFamily:
      '"Inter Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    monoFontFamily:
      '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: 13, // px, the base size of the page text
    monoFontSize: 12, // px: IDs, task types, queue names, payloads, numbers
    smallFontSize: 12, // px: table headers, captions
    microFontSize: 11, // px: section labels, badges, counts, chart ticks
    h1: { fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" },
    h2: { fontSize: 18, fontWeight: 600, letterSpacing: "-0.01em" },
    h3: { fontSize: 15, fontWeight: 600 },
  },
  spacing: 8,
  shape: {
    borderRadius: 6, // panels, buttons, inputs
  },
  breakpoints: { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 },
  // App-specific values that are not part of MUI's theme and are the same in
  // light and dark mode. Exposed on the theme as theme.shell. Sizes in px.
  shell: {
    sidebarWidth: 216,
    contentMaxWidth: 1480,
    // Gaps in spacing units: inside a page, and between its sections.
    gap: 2, // 16px
    sectionGap: 3, // 24px
    density: {
      row: 36, // data table row
      head: 32, // data table header
      panelHead: 40, // panel header
      kvRow: 28, // key/value list row (task details, Redis)
    },
    // Radii in px; panels, buttons and inputs use shape.borderRadius (6).
    radius: {
      indicator: 1, // 2px accent bars and legend lines
      bar: 2, // meters and the state distribution bar
      chip: 4, // state chips, badges
      dialog: 8,
    },
    // Icon sizes in px, from the smallest (inline in a caption) to the
    // empty-page mark.
    iconSize: {
      xs: 14, // in captions and mono lines: back arrow, copy, search
      sm: 16, // in alerts and notices
      md: 17, // row and menu actions, nav items, dialog marks
      lg: 18, // toolbar and pagination buttons
      xl: 28, // the mark of a page-wide message
    },
  },
};
