import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsProvider, ThemePreference, useSettings } from "../settings";
import SettingsView from "./SettingsView";

const STORAGE_KEY = "asynqmon:state";

function ThemeReader() {
  return <span data-testid="theme">{useSettings().themePreference}</span>;
}

afterEach(() => {
  localStorage.clear();
});

describe("SettingsView", () => {
  it("shows the saved settings and changes the theme for the whole app", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ settings: { pollInterval: 3, themePreference: 0 } })
    );
    render(
      <SettingsProvider>
        <SettingsView />
        <ThemeReader />
      </SettingsProvider>
    );
    expect(screen.getByText(/Every 3 seconds/)).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: "Always",
      })
    );
    expect(screen.getByTestId("theme")).toHaveTextContent(
      String(ThemePreference.Always)
    );
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).settings.themePreference
    ).toBe(ThemePreference.Always);
  });
});
