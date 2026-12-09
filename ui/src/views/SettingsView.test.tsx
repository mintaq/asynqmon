import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NotificationsProvider } from "../notifications";
import { SettingsProvider, ThemePreference, useSettings } from "../settings";
import { renderWithTheme } from "../testing";
import SettingsView from "./SettingsView";

const STORAGE_KEY = "asynqmon:state";

function ThemeReader() {
  return <span data-testid="theme">{useSettings().themePreference}</span>;
}

function savedSettings() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY)!).settings;
}

function renderView() {
  return renderWithTheme(
    <SettingsProvider>
      <NotificationsProvider>
        <SettingsView />
        <ThemeReader />
      </NotificationsProvider>
    </SettingsProvider>
  );
}

function display() {
  return screen.getByRole("region", { name: "Display" });
}

beforeEach(() => {
  window.READ_ONLY = false;
  window.PROMETHEUS_SERVER_ADDRESS = "";
  window.ROOT_PATH = "";
});

afterEach(() => {
  localStorage.clear();
});

describe("SettingsView", () => {
  it("shows the saved settings", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        settings: {
          pollInterval: 3,
          themePreference: ThemePreference.Always,
          taskRowsPerPage: 30,
        },
      })
    );
    renderView();

    expect(within(display()).getByText(/Currently every/)).toHaveTextContent(
      "Currently every 3s."
    );
    expect(
      screen.getByRole("slider", { name: "Polling interval in seconds" })
    ).toHaveValue("3");
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "System" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByRole("button", { name: "30" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("changes the theme for the whole app, saves it and says so", async () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));

    expect(screen.getByTestId("theme")).toHaveTextContent(
      String(ThemePreference.Always)
    );
    expect(savedSettings().themePreference).toBe(ThemePreference.Always);
    expect(await screen.findByRole("status")).toHaveTextContent("Theme saved");

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(savedSettings().themePreference).toBe(ThemePreference.Never);
  });

  it("saves the rows per page", async () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: "60" }));

    expect(savedSettings().taskRowsPerPage).toBe(60);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Rows per page saved"
    );
  });

  it("saves the polling interval once the slider is let go", async () => {
    renderView();
    const slider = screen.getByRole("slider", {
      name: "Polling interval in seconds",
    });

    fireEvent.change(slider, { target: { value: 12 } });

    expect(within(display()).getByText(/Currently every/)).toHaveTextContent(
      "Currently every 12s."
    );
    expect(savedSettings().pollInterval).toBe(12);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Polling interval saved"
    );
  });

  it("shows what the server was started with, read-only", () => {
    window.READ_ONLY = true;
    window.PROMETHEUS_SERVER_ADDRESS = "http://localhost:9090";
    window.ROOT_PATH = "/monitoring";
    renderView();

    const server = screen.getByRole("region", { name: "Server" });
    expect(within(server).getByText("Read-only mode").nextSibling).toHaveTextContent("on");
    expect(within(server).getByText("Prometheus").nextSibling).toHaveTextContent(
      "http://localhost:9090"
    );
    expect(within(server).getByText("Root path").nextSibling).toHaveTextContent(
      "/monitoring"
    );
    expect(within(server).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says when Prometheus is not configured and the root path is empty", () => {
    renderView();

    const server = screen.getByRole("region", { name: "Server" });
    expect(within(server).getByText("Read-only mode").nextSibling).toHaveTextContent("off");
    expect(within(server).getByText("Prometheus").nextSibling).toHaveTextContent(
      "not configured"
    );
    expect(within(server).getByText("Root path").nextSibling).toHaveTextContent(
      /^\/$/
    );
  });
});
