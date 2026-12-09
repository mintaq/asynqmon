// Number formats: every count the UI shows, and the error rates.

// formatCount is a task count with thousands separators.
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

// formatAxisCount is a count as a tick label on a Dashboard chart axis
// (Queue size by state, Processed / failed). The label must fit about five
// mono characters at 11px: "6,000,000" is cut off at the left edge.
// Ticks are Recharts' round steps from 0 (0, 75000, 150000 …; 0, 2M, 4M …),
// and two ticks of one axis must never read the same.
// Compact notation ("4M", "250K") with three significant digits keeps the
// steps Recharts picks distinct: 1.25M and 3.75M stay as they are instead of
// rounding to 1.3M, and nothing under a thousand changes.
const axisCountFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

export function formatAxisCount(n: number): string {
  return axisCountFormat.format(n);
}

// errorRate is failed / processed as a percentage with one decimal
// ("33.3%"), or "—" when nothing was processed.
export function errorRate(failed: number, processed: number): string {
  if (processed === 0) return "—";
  return `${((failed / processed) * 100).toFixed(1)}%`;
}
