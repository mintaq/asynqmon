import { describe, expect, it } from "vitest";
import { categoryAxisLayout, truncateLabel } from "./axisLabels";

describe("categoryAxisLayout", () => {
  it("fits the axis to the longest label", () => {
    // 20 characters at 6.6px, plus 12px of padding.
    expect(
      categoryAxisLayout(["delivery_reddit", "delivery_chatgpt_ads"], 6.6, 180)
    ).toEqual({ width: 144, maxChars: 25 });
  });

  it("stops growing at the maximum width", () => {
    const layout = categoryAxisLayout(["a".repeat(60)], 6.6, 180);
    expect(layout).toEqual({ width: 177, maxChars: 25 });
    expect(layout.width).toBeLessThanOrEqual(180);
  });

  it("keeps short labels on a narrow axis", () => {
    expect(categoryAxisLayout(["a", "low"], 6.6, 180).width).toBe(32);
  });

  it("counts characters, not UTF-16 code units", () => {
    expect(categoryAxisLayout(["📦📦"], 10, 100).width).toBe(32);
  });
});

describe("truncateLabel", () => {
  it("leaves a label that fits as it is", () => {
    expect(truncateLabel("delivery_tiktok", 15)).toBe("delivery_tiktok");
  });

  it("cuts a longer label at its end, ellipsis included in the count", () => {
    expect(truncateLabel("delivery_chatgpt_ads", 12)).toBe("delivery_ch…");
    expect(truncateLabel("delivery_chatgpt_ads", 12)).toHaveLength(12);
  });

  it("never splits a character", () => {
    expect(truncateLabel("📦📦📦", 2)).toBe("📦…");
  });
});
