import { describe, expect, it } from "vitest";
import { parseDuration } from "./utils";

describe("parseDuration", () => {
  it.each([
    ["45s", 45],
    ["90m", 5400],
    ["2h", 7200],
    ["1.5h", 5400],
  ])("reads %s as %i seconds", (text, seconds) => {
    expect(parseDuration(text)).toBe(seconds);
  });

  it.each(["", "h", "90", "1h30m", "an hour", "0m", "-5m"])(
    "refuses %j",
    (text) => {
      expect(() => parseDuration(text)).toThrow();
    }
  );
});
