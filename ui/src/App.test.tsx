import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import * as api from "./api";
import { queryClient } from "./queryClient";
import { SettingsProvider } from "./settings";
import App from "./App";

vi.mock("./api");

// recharts draws nothing in jsdom; the dashboard's charts are not under test.
vi.mock("./components/QueueSizeChart", () => ({ default: () => null }));
vi.mock("./components/ProcessedTasksChart", () => ({ default: () => null }));
vi.mock("./components/DailyStatsChart", () => ({ default: () => null }));

const mocked = vi.mocked(api);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

// The same providers index.tsx mounts around App, and nothing else: the app
// must need no other store or context from outside.
function renderApp() {
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  vi.resetAllMocks();
  window.ROOT_PATH = "";
  window.READ_ONLY = false;
  window.history.replaceState(null, "", "/");
  mocked.listQueueStats.mockResolvedValue({ stats: {} });
  mocked.listQueues.mockResolvedValue({
    queues: [
      {
        queue: "critical",
        paused: false,
        size: 3,
        groups: 0,
        latency_msec: 0,
        display_latency: "0s",
        memory_usage_bytes: 0,
        active: 0,
        pending: 3,
        aggregating: 0,
        scheduled: 0,
        retry: 0,
        archived: 0,
        completed: 0,
        processed: 0,
        failed: 0,
        timestamp: "2026-12-08T00:00:00Z",
      },
    ],
  });
  mocked.listServers.mockResolvedValue({ servers: [] });
});

describe("App", () => {
  it("renders the dashboard at the root path", async () => {
    renderApp();
    expect(
      await screen.findByRole("link", { name: "critical" })
    ).toBeInTheDocument();
  });

  it("navigates to another screen from the drawer", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("link", { name: "Servers" }));
    expect(
      await screen.findByText("No servers found at this time.")
    ).toBeInTheDocument();
    expect(mocked.listServers).toHaveBeenCalled();
  });
});
