import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { loadSettings, saveSettings } from "./localStorage";

export enum ThemePreference {
  SystemDefault,
  Always,
  Never,
}

// The page sizes a task table offers (TasksPagination, Settings) and the
// default one (taskRowsPerPage).
export const rowsPerPageOptions = [10, 20, 30, 60, 100];
export const defaultPageSize = 20;

// Time range of the "Processed Tasks" chart on the dashboard.
export type DailyStatsKey = "today" | "last-7d" | "last-30d" | "last-90d";
export const defaultDailyStatsKey: DailyStatsKey = "last-7d";

// Settings is the UI state that doesn't come from the server. It is saved to
// localStorage in the format v0.7.2 used, so the field names must not
// change.
export interface Settings {
  // Time between data refreshes, in seconds.
  pollInterval: number;

  // UI theme setting.
  themePreference: ThemePreference;

  // Whether v0.7.2's drawer was open. The sidebar no longer collapses, so
  // nothing reads it; it stays so the saved format doesn't change.
  isDrawerOpen: boolean;

  // Number of tasks displayed in task table.
  taskRowsPerPage: number;

  // Type of the chart displayed for "Processed Tasks" section in dashboard.
  dailyStatsChartType: DailyStatsKey;
}

export const defaultSettings: Settings = {
  pollInterval: 8,
  themePreference: ThemePreference.SystemDefault,
  isDrawerOpen: true,
  taskRowsPerPage: defaultPageSize,
  dailyStatsChartType: defaultDailyStatsKey,
};

type UpdateSettings = (patch: Partial<Settings>) => void;

const SettingsContext = createContext<{
  settings: Settings;
  updateSettings: UpdateSettings;
} | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({
    ...defaultSettings,
    ...loadSettings(),
  }));
  useEffect(() => saveSettings(settings), [settings]);
  const updateSettings: UpdateSettings = (patch) =>
    setSettings((prev) => ({ ...prev, ...patch }));
  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

function useSettingsContext() {
  const ctx = useContext(SettingsContext);
  if (ctx === null) {
    throw new Error("useSettings must be used inside <SettingsProvider>");
  }
  return ctx;
}

// useSettings returns the current settings.
export function useSettings(): Settings {
  return useSettingsContext().settings;
}

// useUpdateSettings returns a function that changes some settings; every
// screen sees the change on its next render.
export function useUpdateSettings(): UpdateSettings {
  return useSettingsContext().updateSettings;
}
