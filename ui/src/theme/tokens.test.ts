import { describe, expect, it } from "vitest";
import { TaskState } from "../types/taskState";
import { ThemeMode, tokens } from "./tokens";

// WCAG 2 contrast ratio between two opaque hex colours.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const modes: ThemeMode[] = ["light", "dark"];
const states: TaskState[] = [
  "active",
  "pending",
  "aggregating",
  "scheduled",
  "retry",
  "archived",
  "completed",
];

describe("design tokens (#5, step 2)", () => {
  it("has the approved neutral and accent values", () => {
    expect(tokens.modes.light).toMatchObject({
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
    });
    expect(tokens.modes.dark).toMatchObject({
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
    });
  });

  it("has the approved state colours", () => {
    expect(tokens.taskStates.light.retry).toEqual({
      bg: "#fffbeb",
      border: "#fde68a",
      fg: "#b45309",
      solid: "#d97706",
    });
    expect(tokens.taskStates.dark.active.solid).toBe("#818cf8");
    expect(tokens.taskStates.dark.archived.solid).toBe("#fb7185");
  });

  it.each(modes)("keeps muted text readable (AA) in %s mode", (mode) => {
    const m = tokens.modes[mode];
    // Not on sunken: textMuted there is 4.40:1 in light mode, as approved
    // (the table header's 12/500 text).
    for (const bg of [m.canvas, m.surface]) {
      expect(contrast(m.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(m.accentText, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(modes)(
    "gives every state an AA chip and a 3:1 dot in %s mode",
    (mode) => {
      const surface = tokens.modes[mode].surface;
      for (const state of states) {
        const tone = tokens.taskStates[mode][state];
        expect(contrast(tone.fg, tone.bg), state).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tone.solid, surface), state).toBeGreaterThanOrEqual(3);
      }
    }
  );

  it.each(modes)(
    "keeps the Servers grid's numbers readable (AA) on every utilization fill in %s mode",
    (mode) => {
      // ServersGrid: busy on the active tone's bg, near full on its border,
      // full on its solid with the surface colour as text.
      const m = tokens.modes[mode];
      const active = tokens.taskStates[mode].active;
      expect(contrast(m.text, active.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(m.text, active.border)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(m.surface, active.solid)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it.each(modes)("draws chart lines at 3:1 or more in %s mode", (mode) => {
    const surface = tokens.modes[mode].surface;
    expect(tokens.chartSeries[mode]).toHaveLength(8);
    for (const color of tokens.chartSeries[mode]) {
      expect(contrast(color, surface), color).toBeGreaterThanOrEqual(3);
    }
  });
});
