import { describe, expect, it } from "vitest";
import { metricFormats, niceTicks } from "./metricFormats";

describe("niceTicks", () => {
  it.each([
    [0.01, [0, 0.0025, 0.005, 0.0075, 0.01]],
    [0.7, [0, 0.2, 0.4, 0.6, 0.8]],
    [9, [0, 2.5, 5, 7.5, 10]],
    [1234, [0, 500, 1000, 1500]],
    [0, [0, 1]],
  ])("covers 0 to %d in round steps", (max, ticks) => {
    expect(niceTicks(max)).toEqual(ticks);
  });
});

describe("axis labels", () => {
  // On an axis the labels must differ: "0.01, 0.01" reads as a flat line.
  it.each([
    ["number", 0.01, ["0", "0.0025", "0.005", "0.0075", "0.01"]],
    ["number", 9, ["0", "2.5", "5", "7.5", "10"]],
    ["number", 12345, ["0", "5,000", "10,000", "15,000"]],
    ["percent", 0.01, ["0%", "0.25%", "0.5%", "0.75%", "1%"]],
    ["percent", 0.5, ["0%", "20%", "40%", "60%"]],
    ["seconds", 0.08, ["0s", "0.02s", "0.04s", "0.06s", "0.08s"]],
    ["seconds", 90, ["0s", "25s", "50s", "75s", "100s"]],
  ] as const)("%s up to %d", (kind, max, labels) => {
    const ticks = niceTicks(max);
    const step = ticks[1] - ticks[0];
    expect(ticks.map((t) => metricFormats[kind](t, step))).toEqual(labels);
  });
});

describe("values", () => {
  it.each([
    ["number", 0.004, "0"],
    ["number", 3.14159, "3.14"],
    ["number", 1234.5, "1,235"],
    ["percent", 0.1234, "12.3%"],
    ["seconds", 1.25, "1.3s"],
    ["bytes", 2048, "2.05 kB"],
  ] as const)("writes a %s of %d as %s", (kind, v, text) => {
    expect(metricFormats[kind](v)).toBe(text);
  });
});
