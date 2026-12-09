import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import * as api from "./api";
import { queryClient } from "./queryClient";
import { SettingsProvider } from "./settings";
import App from "./App";

vi.mock("./api");

// recharts draws nothing in jsdom; the dashboard's charts are not under test.
vi.mock("./components/QueueSizeChart", () => ({ default: () => null }));
vi.mock("./components/DailyStatsChart", () => ({ default: () => null }));

const mocked = vi.mocked(api);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function queue(overrides: Partial<api.Queue>): api.Queue {
  return {
    queue: "default",
    paused: false,
    size: 0,
    groups: 0,
    latency_msec: 0,
    display_latency: "0s",
    memory_usage_bytes: 0,
    active: 0,
    pending: 0,
    aggregating: 0,
    scheduled: 0,
    retry: 0,
    archived: 0,
    completed: 0,
    processed: 0,
    failed: 0,
    timestamp: "2026-12-08T00:00:00Z",
    ...overrides,
  };
}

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
  window.PROMETHEUS_SERVER_ADDRESS = "";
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

  it("navigates to another screen from the sidebar", async () => {
    renderApp();
    const nav = screen.getByRole("navigation", { name: "Main" });
    fireEvent.click(within(nav).getByRole("link", { name: "Servers" }));
    expect(
      await screen.findByText("No servers running")
    ).toBeInTheDocument();
    expect(mocked.listServers).toHaveBeenCalled();
  });

  it("marks the current screen in the sidebar", async () => {
    renderApp();
    const nav = screen.getByRole("navigation", { name: "Main" });
    const queues = within(nav).getByRole("link", { name: "Queues" });
    const servers = within(nav).getByRole("link", { name: "Servers" });
    expect(queues).toHaveAttribute("aria-current", "page");
    expect(servers).not.toHaveAttribute("aria-current");
    fireEvent.click(servers);
    expect(servers).toHaveAttribute("aria-current", "page");
    expect(queues).not.toHaveAttribute("aria-current");
  });

  it("links Metrics only when a Prometheus server is set", () => {
    renderApp();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(
      ["Queues", "Servers", "Schedulers", "Redis", "Settings"]
    );
  });

  it("lists every queue in the sidebar to jump to", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({ queue: "critical", size: 10, retry: 1 }),
        queue({ queue: "default", size: 71, retry: 3, archived: 3 }),
        queue({ queue: "reports", size: 5, paused: true }),
      ],
    });
    renderApp();
    const list = screen.getByRole("navigation", { name: "Queues" });
    const links = await within(list).findAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "critical110",
      "default3371",
      "reports5",
    ]);
    expect(
      within(links[1]).getByLabelText("3 retry")
    ).toBeInTheDocument();
    expect(within(links[1]).getByLabelText("3 archived")).toBeInTheDocument();
    expect(within(links[2]).getByLabelText("paused")).toBeInTheDocument();
    expect(within(links[2]).getByLabelText("5 tasks")).toBeInTheDocument();

    fireEvent.click(links[1]);
    expect(links[1]).toHaveAttribute("aria-current", "page");
    expect(links[0]).not.toHaveAttribute("aria-current");
    // One current page in the sidebar: the queue, not also the Queues screen.
    const main = screen.getByRole("navigation", { name: "Main" });
    expect(within(main).getByRole("link", { name: "Queues" })).not.toHaveAttribute(
      "aria-current"
    );
  });

  it("says how often it polls", () => {
    renderApp();
    expect(screen.getByText("polling every 8s")).toBeInTheDocument();
  });
});
