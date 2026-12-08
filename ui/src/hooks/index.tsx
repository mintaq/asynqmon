import { useEffect } from "react";
import { useSettings } from "../settings";

// usePollIntervalMs returns the poll interval from Settings in milliseconds,
// ready for useQuery's refetchInterval. A change in Settings re-renders every
// caller, and Query picks up the new refetchInterval.
export function usePollIntervalMs(): number {
  return useSettings().pollInterval * 1000;
}

// usePolling repeatedly calls doFn with a fix time delay specified
// by interval (in millisecond).
export function usePolling(doFn: () => void, interval: number) {
  useEffect(() => {
    doFn();
    const id = setInterval(doFn, interval * 1000);
    return () => clearInterval(id);
  }, [interval, doFn]);
}
