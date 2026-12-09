import { describe, expect, it } from "vitest";
import { errorRate, formatAxisCount, formatCount } from "./queueFormat";

describe("formatCount", () => {
  it("writes en-US thousands separators", () => {
    expect(formatCount(6048292)).toBe("6,048,292");
  });
});

describe("formatAxisCount", () => {
  it("leaves counts under a thousand as they are", () => {
    expect([0, 15, 25, 75, 100, 999].map(formatAxisCount)).toEqual([
      "0",
      "15",
      "25",
      "75",
      "100",
      "999",
    ]);
  });

  it("shortens thousands and millions to fit the axis", () => {
    expect(
      [75000, 150000, 4000000, 16000000, 1500000000].map(formatAxisCount)
    ).toEqual(["75K", "150K", "4M", "16M", "1.5B"]);
  });

  it("keeps quarter steps distinct", () => {
    const ticks = [0, 1250000, 2500000, 3750000, 5000000].map(formatAxisCount);
    expect(ticks).toEqual(["0", "1.25M", "2.5M", "3.75M", "5M"]);
    expect(new Set(ticks).size).toBe(ticks.length);
  });

  it("fits about five characters for every round step", () => {
    for (const step of [1, 2, 2.5, 5]) {
      for (let exp = 0; exp <= 9; exp++) {
        for (let i = 0; i <= 8; i++) {
          expect(formatAxisCount(i * step * 10 ** exp).length).toBeLessThanOrEqual(5);
        }
      }
    }
  });
});

describe("errorRate", () => {
  it("is a percentage with one decimal, or a dash for nothing processed", () => {
    expect(errorRate(1, 3)).toBe("33.3%");
    expect(errorRate(0, 0)).toBe("—");
  });
});
