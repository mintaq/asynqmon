import { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import settingsReducer from "../reducers/settingsReducer";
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

// Only the settings slice: the view must not read any other Redux state.
function renderView(ui: ReactNode, url = "/q/metrics") {
  const store = configureStore({
    reducer: combineReducers({ settings: settingsReducer }),
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Provider store={store}>
        <ThemeProvider theme={createAppTheme("light")}>
          <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
        </ThemeProvider>
      </Provider>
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

afterEach(() => {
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
});
