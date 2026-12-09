import { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import { SettingsProvider } from "../settings";
import { createAppTheme } from "../theme";
import * as api from "../api";
import MetricsView from "./MetricsView";

vi.mock("../api");

// recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function renderView(ui: ReactNode, url = "/q/metrics") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

const series: api.PrometheusMetricsResponse = {
  status: "success",
  data: { resultType: "matrix", result: [] },
};

// Only the charts present in a response are rendered.
const processedOnly = {
  tasks_processed_per_second: series,
} as api.MetricsResponse;
const processedAndFailed = {
  tasks_processed_per_second: series,
  tasks_failed_per_second: series,
} as api.MetricsResponse;

function queue(name: string): api.Queue {
  return { queue: name } as api.Queue;
}

const hour = 60 * 60;

// A promise the test settles by hand, to look at the page mid-request.
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

// setVisibility makes the tab hidden or visible, as the browser does, and
// fires the event Query's focusManager listens to.
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  window.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  setVisibility("visible");
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("MetricsView", () => {
  it("fetches the last hour for every queue by default", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("critical")],
    });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);

    renderView(<MetricsView />);

    expect(await screen.findByText("Tasks Processed")).toBeInTheDocument();
    expect(api.getMetrics).toHaveBeenCalledWith(expect.any(Number), hour, []);
  });

  it("takes the window from the URL", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);

    renderView(<MetricsView />, "/q/metrics?end=1765180800&duration=21600");

    expect(await screen.findByText("Tasks Processed")).toBeInTheDocument();
    expect(api.getMetrics).toHaveBeenCalledWith(1765180800, 6 * hour, []);
  });

  it("keeps the charts on screen while a new duration loads", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    const sixHours = deferred<api.MetricsResponse>();
    vi.mocked(api.getMetrics).mockImplementation(async (_end, duration) =>
      duration === hour ? processedOnly : sixHours.promise
    );

    renderView(<MetricsView />);
    await screen.findByText("Tasks Processed");

    fireEvent.click(screen.getByRole("button", { name: /Realtime: 1h/ }));
    fireEvent.click(screen.getByLabelText("6h"));

    await vi.waitFor(() =>
      expect(api.getMetrics).toHaveBeenCalledWith(
        expect.any(Number),
        6 * hour,
        []
      )
    );
    // The 6h request is still pending: the 1h charts stay, no blank page.
    expect(screen.getByText("Tasks Processed")).toBeInTheDocument();
    expect(screen.queryByText("Tasks Failed")).not.toBeInTheDocument();

    sixHours.resolve(processedAndFailed);
    expect(await screen.findByText("Tasks Failed")).toBeInTheDocument();
  });

  it("refetches for the remaining queues when one is filtered out", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("critical"), queue("low")],
    });
    const filtered = deferred<api.MetricsResponse>();
    vi.mocked(api.getMetrics).mockImplementation(async (_end, _dur, queues) =>
      queues.length === 0 ? processedOnly : filtered.promise
    );

    renderView(<MetricsView />);
    await screen.findByText("Tasks Processed");

    fireEvent.click(screen.getByLabelText("filter"));
    fireEvent.click(await screen.findByRole("checkbox", { name: "low" }));

    await vi.waitFor(() =>
      expect(api.getMetrics).toHaveBeenCalledWith(expect.any(Number), hour, [
        "default",
        "critical",
      ])
    );
    expect(screen.getByText("Tasks Processed")).toBeInTheDocument();

    filtered.resolve(processedAndFailed);
    expect(await screen.findByText("Tasks Failed")).toBeInTheDocument();
  });

  it("doesn't move the real-time window while the tab is hidden, and catches up once on return", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
    const pollMs = 8000; // the default Settings poll interval
    const calls = () => vi.mocked(api.getMetrics).mock.calls;

    renderView(<MetricsView />);
    await screen.findByText("Tasks Processed");

    // Visible: every poll interval moves the window and fetches it.
    let before = calls().length;
    await vi.advanceTimersByTimeAsync(pollMs);
    await vi.waitFor(() => expect(calls().length).toBe(before + 1));

    // Hidden: no requests, however long the tab stays hidden.
    setVisibility("hidden");
    before = calls().length;
    await vi.advanceTimersByTimeAsync(5.5 * pollMs);
    expect(calls().length).toBe(before);

    // Back, mid-interval: one request, for a window that ends now, and the
    // next one a whole poll interval later.
    const returnedAt = Math.floor(Date.now() / 1000);
    setVisibility("visible");
    await vi.waitFor(() => expect(calls().length).toBe(before + 1));
    expect(calls()[before][0]).toBe(returnedAt);
    await vi.advanceTimersByTimeAsync(0.75 * pollMs);
    expect(calls().length).toBe(before + 1);
    await vi.advanceTimersByTimeAsync(0.25 * pollMs);
    await vi.waitFor(() => expect(calls().length).toBe(before + 2));
    expect(calls()[before + 1][0] - returnedAt).toBeGreaterThanOrEqual(pollMs / 1000);
  });
});
