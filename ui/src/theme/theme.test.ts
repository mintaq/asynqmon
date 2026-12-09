import { describe, expect, it } from "vitest";
import { createAppTheme } from ".";
import { ThemeMode } from "./tokens";

const modes: ThemeMode[] = ["light", "dark"];

// px of a rem size, with the browser's default 16px root.
const px = (rem: string | number | undefined) => {
  expect(String(rem)).toMatch(/rem$/);
  return parseFloat(String(rem)) * 16;
};

describe("app theme", () => {
  // The design's sizes (#5, step 2): 13 base, 12 mono and table headers,
  // h1 22, h2 18, h3 15.
  it("sets text at the px the design states", () => {
    const { typography } = createAppTheme("light");
    expect(px(typography.body1.fontSize)).toBe(13);
    expect(px(typography.body2.fontSize)).toBe(13);
    expect(px(typography.button.fontSize)).toBe(13);
    expect(px(typography.mono.fontSize)).toBe(12);
    expect(px(typography.caption.fontSize)).toBe(12);
    expect(px(typography.h1.fontSize)).toBe(22);
    expect(px(typography.h2.fontSize)).toBe(18);
    expect(px(typography.h3.fontSize)).toBe(15);
    expect(px(typography.micro.fontSize)).toBe(11);
  });

  it("converts px to rem one to one, for MUI's own sizes too", () => {
    const { typography } = createAppTheme("light");
    expect(px(typography.pxToRem(11))).toBe(11);
    expect(px(typography.pxToRem(13))).toBe(13);
  });

  it.each(modes)(
    "keeps the task-state hues off the status colours (%s)",
    (mode) => {
      const { palette } = createAppTheme(mode);
      const stateColours = Object.values(palette.taskStates).flatMap((t) => [
        t.bg,
        t.border,
        t.fg,
        t.solid,
      ]);
      for (const status of [palette.warning, palette.info, palette.success]) {
        expect(stateColours).not.toContain(status.main);
      }
    }
  );
});
