import { describe, expect, it } from "vitest";
import { describeCronSpec } from "./cronSpec";

describe("describeCronSpec", () => {
  it.each([
    ["@every 30s", "every 30s"],
    ["@every 1h30m", "every 1h30m"],
  ])("describes the interval of %s", (spec, words) => {
    expect(describeCronSpec(spec)).toBe(words);
  });

  it.each([
    ["@hourly", "every hour"],
    ["@daily", "every day at 00:00"],
    ["@midnight", "every day at 00:00"],
    ["@weekly", "every Sunday at 00:00"],
    ["@monthly", "on day 1 of every month at 00:00"],
    ["@yearly", "every January 1 at 00:00"],
    ["@annually", "every January 1 at 00:00"],
  ])("describes the descriptor %s", (spec, words) => {
    expect(describeCronSpec(spec)).toBe(words);
  });

  it.each([
    ["* * * * *", "every minute"],
    ["*/5 * * * *", "every 5 minutes"],
    ["15 * * * *", "every hour at minute 15"],
    ["0 */2 * * *", "every 2 hours"],
    ["0 3 * * *", "every day at 03:00"],
    ["30 9 * * 1", "every Monday at 09:30"],
    ["0 9 * * 0", "every Sunday at 09:00"],
    ["0 18 * * 1-5", "every weekday at 18:00"],
    ["0 0 1 * *", "on day 1 of every month at 00:00"],
    ["0 6 15 6 *", "every June 15 at 06:00"],
  ])("describes the cron expression %s", (spec, words) => {
    expect(describeCronSpec(spec)).toBe(words);
  });

  // asynq's scheduler takes robfig/cron specs, which may name their own
  // time zone.
  it.each([
    ["CRON_TZ=Asia/Tokyo 0 3 * * *", "every day at 03:00 (Asia/Tokyo)"],
    ["TZ=UTC @daily", "every day at 00:00 (UTC)"],
  ])("names the time zone of %s", (spec, words) => {
    expect(describeCronSpec(spec)).toBe(words);
  });

  it.each([
    "1,31 3 * * *",
    "0 3 * 2 1",
    "0 0 0 * * *",
    "@reboot",
    "not a spec",
    "",
  ])("leaves %j undescribed", (spec) => {
    expect(describeCronSpec(spec)).toBeNull();
  });
});
