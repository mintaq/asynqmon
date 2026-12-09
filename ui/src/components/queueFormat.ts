// Number formats: every count the UI shows, and the error rates.

// formatCount is a task count with thousands separators.
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

// errorRate is failed / processed as a percentage with one decimal
// ("33.3%"), or "—" when nothing was processed.
export function errorRate(failed: number, processed: number): string {
  if (processed === 0) return "—";
  return `${((failed / processed) * 100).toFixed(1)}%`;
}
