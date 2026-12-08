import { useSettings } from "../settings";

// usePollIntervalMs returns the poll interval from Settings in milliseconds,
// ready for useQuery's refetchInterval. A change in Settings re-renders every
// caller, and Query picks up the new refetchInterval.
export function usePollIntervalMs(): number {
  return useSettings().pollInterval * 1000;
}
