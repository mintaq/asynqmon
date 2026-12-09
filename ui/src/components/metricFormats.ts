// How the Metrics charts write their values. A value alone (the value now,
// the hover readout) has a fixed precision; a y-axis label has as many
// decimals as the step between ticks needs, so two ticks never read the
// same ("0.01, 0.01").
import prettyBytes from "pretty-bytes";
import { formatCount } from "./queueFormat";

// A format writes a value; given the axis step, it writes an axis label.
export type MetricFormat = (value: number, step?: number) => string;

// niceTicks is 0 to just above max in about count round steps (1, 2, 2.5
// or 5 times a power of ten). All zeros give 0 and 1.
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const step =
    (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) *
    mag;
  const n = Math.ceil(+(max / step).toPrecision(12));
  return Array.from({ length: n + 1 }, (_, i) => +(i * step).toPrecision(12));
}

// decimalsOf is the number of decimals a step needs: 2.5 needs 1, 0.02 2.
function decimalsOf(step: number): number {
  const s = +step.toPrecision(6);
  const exp = Math.floor(Math.log10(s));
  const mantissa = +(s / 10 ** exp).toPrecision(6);
  return Math.max(0, -exp + (Number.isInteger(mantissa) ? 0 : 1));
}

function fixed(v: number, decimals: number): string {
  return v.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

export const metricFormats: Record<
  "number" | "percent" | "seconds" | "bytes",
  MetricFormat
> = {
  // A count or a rate: whole numbers from 100 up, else at most two decimals.
  number: (v, step) =>
    step !== undefined
      ? fixed(v, decimalsOf(step))
      : Math.abs(v) >= 100
        ? formatCount(Math.round(v))
        : String(+v.toFixed(2)),
  // A share (0.123) as a percentage.
  percent: (v, step) =>
    step !== undefined
      ? `${fixed(v * 100, decimalsOf(step * 100))}%`
      : `${(v * 100).toFixed(1)}%`,
  seconds: (v, step) =>
    step !== undefined ? `${fixed(v, decimalsOf(step))}s` : `${v.toFixed(1)}s`,
  // prettyBytes keeps three significant digits, enough between ticks.
  bytes: (v) => {
    try {
      return prettyBytes(v);
    } catch {
      return v + "B";
    }
  },
};
