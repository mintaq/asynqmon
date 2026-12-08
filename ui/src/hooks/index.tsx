import { useEffect } from "react";
import { useSelector } from "react-redux";
import { AppState } from "../store";

// usePollIntervalMs returns the poll interval from Settings in milliseconds,
// ready for useQuery's refetchInterval. It reads Redux until the settings move
// to SettingsProvider (#5); only this hook changes then.
export function usePollIntervalMs(): number {
  return useSelector((state: AppState) => state.settings.pollInterval) * 1000;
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
