import { ReactNode } from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  SettingsProvider,
  ThemePreference,
  useSettings,
  useUpdateSettings,
} from "./settings";
import { usePollIntervalMs } from "./hooks";

// The key and format the Redux store wrote before #21 (localStorage.ts,
// saveState): {"settings": SettingsState}.
const STORAGE_KEY = "asynqmon:state";

function wrapper({ children }: { children: ReactNode }) {
  return <SettingsProvider>{children}</SettingsProvider>;
}

function renderSettings() {
  return renderHook(
    () => ({ settings: useSettings(), updateSettings: useUpdateSettings() }),
    { wrapper }
  );
}

afterEach(() => {
  localStorage.clear();
});

describe("SettingsProvider", () => {
  it("reads settings saved by the Redux store under the old key", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        settings: {
          pollInterval: 3,
          themePreference: 1, // ThemePreference.Always
          isDrawerOpen: false,
          taskRowsPerPage: 50,
          dailyStatsChartType: "last-30d",
        },
      })
    );
    const { result } = renderSettings();
    expect(result.current.settings).toEqual({
      pollInterval: 3,
      themePreference: ThemePreference.Always,
      isDrawerOpen: false,
      taskRowsPerPage: 50,
      dailyStatsChartType: "last-30d",
    });
  });

  it("fills settings missing from an older save with the defaults", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ settings: { pollInterval: 5 } })
    );
    const { result } = renderSettings();
    expect(result.current.settings).toEqual({
      pollInterval: 5,
      themePreference: ThemePreference.SystemDefault,
      isDrawerOpen: true,
      taskRowsPerPage: 20,
      dailyStatsChartType: "last-7d",
    });
  });

  it("starts from the defaults when nothing or garbage is saved", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    const { result } = renderSettings();
    expect(result.current.settings.pollInterval).toBe(8);
    expect(result.current.settings.taskRowsPerPage).toBe(20);
  });

  it("saves a change under the old key, in the old format", () => {
    const { result } = renderSettings();
    act(() => result.current.updateSettings({ pollInterval: 12 }));
    act(() =>
      result.current.updateSettings({ themePreference: ThemePreference.Never })
    );
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
      settings: {
        pollInterval: 12,
        themePreference: 2,
        isDrawerOpen: true,
        taskRowsPerPage: 20,
        dailyStatsChartType: "last-7d",
      },
    });
  });

  it("a change reaches every consumer, including usePollIntervalMs", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ settings: { pollInterval: 3 } })
    );
    function PollReader() {
      return <span data-testid="poll">{usePollIntervalMs()}</span>;
    }
    function PollSetter() {
      const updateSettings = useUpdateSettings();
      return (
        <button onClick={() => updateSettings({ pollInterval: 15 })}>
          set
        </button>
      );
    }
    render(
      <SettingsProvider>
        <PollReader />
        <PollSetter />
      </SettingsProvider>
    );
    expect(screen.getByTestId("poll")).toHaveTextContent("3000");
    act(() => screen.getByRole("button", { name: "set" }).click());
    expect(screen.getByTestId("poll")).toHaveTextContent("15000");
  });
});
