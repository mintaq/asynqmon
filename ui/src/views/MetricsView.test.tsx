import { ReactNode } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { useLocation } from "react-router";
import { AxiosError, AxiosResponse } from "axios";
import * as api from "../api";
import { renderView } from "../testing";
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

// Shows the URL's query string, to check what the page writes there.
function Search() {
  return <span data-testid="search">{useLocation().search}</span>;
}

function renderMetrics(ui: ReactNode, url = "/q/metrics") {
  return renderView(
    <>
      {ui}
      <Search />
    </>,
    { url }
  ).client;
}

const search = () => screen.getByTestId("search").textContent;

function httpError(status: number, data = ""): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    "ERR_BAD_RESPONSE",
    undefined,
    undefined,
    { status, data } as AxiosResponse
  );
}

function matrix(
  ...series: [queue: string, values: [number, string][]][]
): api.PrometheusMetricsResponse {
  return {
    status: "success",
    data: {
      resultType: "matrix",
      result: series.map(([queue, values]) => ({
        metric: { __name__: "", instance: "", job: "", queue },
        values,
      })),
    },
  };
}

const series = matrix();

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
const nowSec = () => Math.floor(Date.now() / 1000);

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

function chart(title: string) {
  return screen.getByRole("region", { name: title });
}

beforeEach(() => {
  window.PROMETHEUS_SERVER_ADDRESS = "http://localhost:9090";
});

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

    renderMetrics(<MetricsView />);

    expect(await screen.findByText("Tasks processed /s")).toBeInTheDocument();
    expect(api.getMetrics).toHaveBeenCalledWith(expect.any(Number), hour, []);
    expect(screen.getByRole("button", { name: "1h" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByText(/→ now/)).toBeInTheDocument();
  });

  it("takes the window from the URL", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);

    renderMetrics(<MetricsView />, "/q/metrics?end=1765180800&duration=21600");

    expect(await screen.findByText("Tasks processed /s")).toBeInTheDocument();
    expect(api.getMetrics).toHaveBeenCalledWith(1765180800, 6 * hour, []);
    expect(screen.getByRole("button", { name: "6h" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.queryByText(/→ now/)).not.toBeInTheDocument();
  });

  it("keeps the charts on screen while a new duration loads", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    const sixHours = deferred<api.MetricsResponse>();
    vi.mocked(api.getMetrics).mockImplementation(async (_end, duration) =>
      duration === hour ? processedOnly : sixHours.promise
    );

    renderMetrics(<MetricsView />);
    await screen.findByText("Tasks processed /s");

    fireEvent.click(screen.getByRole("button", { name: "6h" }));

    await vi.waitFor(() =>
      expect(api.getMetrics).toHaveBeenCalledWith(
        expect.any(Number),
        6 * hour,
        []
      )
    );
    expect(search()).toBe("?duration=21600");
    // The 6h request is still pending: the 1h charts stay, no blank page.
    expect(screen.getByText("Tasks processed /s")).toBeInTheDocument();
    expect(screen.queryByText("Tasks failed /s")).not.toBeInTheDocument();

    sixHours.resolve(processedAndFailed);
    expect(await screen.findByText("Tasks failed /s")).toBeInTheDocument();
  });

  it("steps the window back and forward, and back to live", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);

    renderMetrics(<MetricsView />);
    await screen.findByText("Tasks processed /s");
    expect(screen.getByRole("button", { name: "Later" })).toBeDisabled();

    const now = nowSec();
    fireEvent.click(screen.getByRole("button", { name: "Earlier" }));

    await vi.waitFor(() => {
      const [end, duration] = vi.mocked(api.getMetrics).mock.lastCall!;
      expect(duration).toBe(hour);
      expect(now - hour - end).toBeLessThanOrEqual(1);
      expect(search()).toBe(`?duration=${hour}&end=${end}`);
    });
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    // A step that reaches now goes live again, even a few seconds later
    // (less than the 8s poll interval), when it lands just short of now.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(Date.now() + 5000);
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    await vi.waitFor(() => expect(search()).toBe(`?duration=${hour}`));
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    vi.useRealTimers();

    // Two back and one forward is still an hour back: no longer live.
    fireEvent.click(screen.getByRole("button", { name: "Earlier" }));
    fireEvent.click(screen.getByRole("button", { name: "Earlier" }));
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    // (The same window as the first step back, still loading: Query fetches
    // it once, so the URL is what to check.)
    await vi.waitFor(() => expect(search()).toMatch(/end=/));
    const fixedEnd = Number(new URLSearchParams(search()!).get("end"));
    expect(Math.abs(nowSec() - hour - fixedEnd)).toBeLessThanOrEqual(6);
    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    await vi.waitFor(() => expect(search()).toBe(`?duration=${hour}`));
    const [liveEnd] = vi.mocked(api.getMetrics).mock.lastCall!;
    expect(nowSec() - liveEnd).toBeLessThanOrEqual(1);
  });

  describe("custom window", () => {
    // The popover of the custom window controls, opened.
    async function openCustom() {
      await screen.findByText("Tasks processed /s");
      fireEvent.click(screen.getByRole("button", { name: /^Custom window/ }));
      return screen.findByRole("dialog", { name: "Custom window" });
    }
    const type = (box: HTMLElement, text: string) => {
      fireEvent.change(box, { target: { value: text } });
      fireEvent.keyDown(box, { key: "Enter" });
    };

    it("fixes the end at a typed time, and says when it can't read one", async () => {
      vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
      vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
      renderMetrics(<MetricsView />);
      const dialog = await openCustom();
      const box = within(dialog).getByRole("textbox", { name: /^End time/ });

      type(box, "next tuesday");
      expect(within(dialog).getByText("End time invalid")).toBeInTheDocument();
      expect(search()).toBe("");

      const end = Date.parse("2025-12-08T08:00:00Z") / 1000;
      type(box, "2025-12-08T08:00:00Z");
      await vi.waitFor(() =>
        expect(api.getMetrics).toHaveBeenLastCalledWith(end, hour, [])
      );
      expect(search()).toBe(`?duration=${hour}&end=${end}`);
      // The popover stays open for more changes; Escape closes it.
      fireEvent.keyDown(dialog, { key: "Escape" });
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
        "aria-pressed",
        "false"
      );
    });

    it("sets a typed duration, which no preset button matches", async () => {
      vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
      vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
      renderMetrics(<MetricsView />);
      const dialog = await openCustom();
      const box = within(dialog).getByRole("textbox", { name: /^Duration/ });

      type(box, "an hour");
      expect(within(dialog).getByText("Duration invalid")).toBeInTheDocument();

      type(box, "90m");
      await vi.waitFor(() =>
        expect(api.getMetrics).toHaveBeenLastCalledWith(
          expect.any(Number),
          90 * 60,
          []
        )
      );
      // Still live: only the length changed.
      expect(search()).toBe("?duration=5400");
      fireEvent.keyDown(dialog, { key: "Escape" });
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      for (const name of ["1h", "6h", "1d", "8d", "30d"]) {
        expect(screen.getByRole("button", { name })).toHaveAttribute(
          "aria-pressed",
          "false"
        );
      }
      expect(
        screen.getByRole("button", { name: /^Custom window/ })
      ).toHaveTextContent("90m");
    });

    it("shifts the window by 5m to 2h, and goes live once it reaches now", async () => {
      vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
      vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
      renderMetrics(<MetricsView />);
      const dialog = await openCustom();
      expect(
        within(dialog)
          .getAllByRole("button", { name: /^(Back|Forward) / })
          .map((b) => b.getAttribute("aria-label"))
      ).toEqual([
        "Back 2h",
        "Back 1h",
        "Back 30m",
        "Back 15m",
        "Back 5m",
        "Forward 5m",
        "Forward 15m",
        "Forward 30m",
        "Forward 1h",
        "Forward 2h",
      ]);

      const now = nowSec();
      fireEvent.click(within(dialog).getByRole("button", { name: "Back 30m" }));
      await vi.waitFor(() => expect(search()).toMatch(/end=/));
      const end = Number(new URLSearchParams(search()!).get("end"));
      expect(Math.abs(now - 30 * 60 - end)).toBeLessThanOrEqual(1);

      fireEvent.click(within(dialog).getByRole("button", { name: "Forward 1h" }));
      await vi.waitFor(() => expect(search()).toBe(`?duration=${hour}`));
    });

    it("freezes the end at now", async () => {
      vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
      vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
      renderMetrics(<MetricsView />);
      const dialog = await openCustom();

      const now = nowSec();
      fireEvent.click(within(dialog).getByRole("button", { name: "Freeze at now" }));
      await vi.waitFor(() => expect(search()).toMatch(/end=/));
      const end = Number(new URLSearchParams(search()!).get("end"));
      expect(Math.abs(now - end)).toBeLessThanOrEqual(1);
    });
  });

  it("fetches only the queues picked in the filter", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("critical"), queue("low")],
    });
    const filtered = deferred<api.MetricsResponse>();
    vi.mocked(api.getMetrics).mockImplementation(async (_end, _dur, queues) =>
      queues.length === 0 ? processedOnly : filtered.promise
    );

    renderMetrics(<MetricsView />);
    await screen.findByText("Tasks processed /s");
    const filter = screen.getByRole("group", { name: "Queues" });

    fireEvent.click(await within(filter).findByRole("button", { name: "low" }));
    fireEvent.click(within(filter).getByRole("button", { name: "critical" }));

    await vi.waitFor(() =>
      expect(api.getMetrics).toHaveBeenCalledWith(expect.any(Number), hour, [
        "low",
        "critical",
      ])
    );
    expect(
      within(filter).getByRole("button", { name: "low" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Tasks processed /s")).toBeInTheDocument();

    filtered.resolve(processedAndFailed);
    expect(await screen.findByText("Tasks failed /s")).toBeInTheDocument();

    fireEvent.click(within(filter).getByRole("button", { name: "All queues" }));
    await vi.waitFor(() =>
      expect(vi.mocked(api.getMetrics).mock.lastCall![2]).toEqual([])
    );
  });

  it("shows each chart's value now: the total, or the max for rates and latency", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("critical")],
    });
    vi.mocked(api.getMetrics).mockResolvedValue({
      queue_size: matrix(
        ["default", [[1, "10"], [2, "40"]]],
        ["critical", [[1, "3"], [2, "2"]]]
      ),
      error_rate: matrix(
        ["default", [[1, "0.5"], [2, "0.125"]]],
        ["critical", [[1, "0"], [2, "NaN"]]]
      ),
      queue_latency_seconds: matrix(
        ["default", [[2, "1.5"]]],
        ["critical", [[2, "12.25"]]]
      ),
      tasks_processed_per_second: matrix(),
    } as api.MetricsResponse);

    renderMetrics(<MetricsView />);

    expect(
      await within(await screen.findByRole("region", { name: "Queue size" })).findByText(
        "42"
      )
    ).toBeInTheDocument();
    expect(within(chart("Queue size")).getByText("total now")).toBeInTheDocument();
    expect(within(chart("Error rate")).getByText("12.5%")).toBeInTheDocument();
    expect(within(chart("Error rate")).getByText("max now")).toBeInTheDocument();
    expect(within(chart("Queue latency")).getByText("12.3s")).toBeInTheDocument();
    // No series at all: no value.
    expect(within(chart("Tasks processed /s")).getByText("—")).toBeInTheDocument();
  });

  it("gives every queue the same colour on every chart, by sorted name", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("low"), queue("critical")],
    });
    vi.mocked(api.getMetrics).mockResolvedValue({
      queue_size: matrix(["low", [[1, "1"]]], ["default", [[1, "1"]]]),
      pending_tasks_by_queue: matrix(["critical", [[1, "1"]]], ["low", [[1, "1"]]]),
    } as api.MetricsResponse);

    renderMetrics(<MetricsView />);
    const size = await screen.findByRole("region", { name: "Queue size" });

    // Sorted: critical, default, low: the palette's first three colours.
    const swatch = (region: HTMLElement, q: string) =>
      within(region).getByTestId(`swatch-${q}`);
    expect(swatch(size, "default")).toHaveStyle({ backgroundColor: "#d97706" });
    expect(swatch(size, "low")).toHaveStyle({ backgroundColor: "#0d9488" });
    const pending = chart("Pending tasks");
    expect(swatch(pending, "critical")).toHaveStyle({
      backgroundColor: "#4f46e5",
    });
    expect(swatch(pending, "low")).toHaveStyle({ backgroundColor: "#0d9488" });
  });

  it("picks a queue out on every chart while its legend entry is hovered", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [queue("default"), queue("critical")],
    });
    const both = matrix(["default", [[1, "1"]]], ["critical", [[1, "2"]]]);
    vi.mocked(api.getMetrics).mockResolvedValue({
      queue_size: both,
      pending_tasks_by_queue: both,
    } as api.MetricsResponse);

    renderMetrics(<MetricsView />);
    const size = await screen.findByRole("region", { name: "Queue size" });
    const legendItem = (region: HTMLElement, q: string) =>
      within(within(region).getByRole("list", { name: "Legend" })).getByText(q);

    fireEvent.mouseEnter(legendItem(size, "default"));
    const pending = chart("Pending tasks");
    expect(legendItem(pending, "critical")).toHaveAttribute("data-dimmed", "true");
    expect(legendItem(pending, "default")).toHaveAttribute("data-dimmed", "false");

    fireEvent.mouseLeave(legendItem(size, "default"));
    expect(legendItem(pending, "critical")).toHaveAttribute("data-dimmed", "false");
  });

  it("says when Prometheus could not give a chart's data", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue({
      tasks_processed_per_second: {
        status: "error",
        error: "query timed out",
        errorType: "timeout",
      },
    } as api.MetricsResponse);

    renderMetrics(<MetricsView />);

    expect(
      await within(
        await screen.findByRole("region", { name: "Tasks processed /s" })
      ).findByText("Failed to get metrics data: query timed out")
    ).toBeInTheDocument();
  });

  it("shows the load error when the metrics request fails", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockRejectedValue(httpError(500, "no prometheus"));

    renderMetrics(<MetricsView />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load metrics: no prometheus"
    );
  });

  it("keeps the charts on screen when a later request fails", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
    const client = renderMetrics(<MetricsView />);
    await screen.findByText("Tasks processed /s");

    vi.mocked(api.getMetrics).mockRejectedValue(httpError(500, "boom"));
    await act(() => client.refetchQueries({ queryKey: ["metrics"] }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Could not refresh: .*boom/
    );
    expect(screen.getByText("Tasks processed /s")).toBeInTheDocument();
  });

  it("explains how to turn Prometheus on when no address is set", async () => {
    window.PROMETHEUS_SERVER_ADDRESS = "";
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });

    renderMetrics(<MetricsView />);

    expect(
      screen.getByRole("heading", { name: "Prometheus is not configured" })
    ).toBeInTheDocument();
    expect(screen.getByText(/--enable-metrics-exporter/)).toHaveTextContent(
      "--prometheus-addr="
    );
    expect(screen.getByText("PrometheusAddress", { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Live" })).not.toBeInTheDocument();
    expect(api.getMetrics).not.toHaveBeenCalled();
  });

  it("doesn't move the real-time window while the tab is hidden, and catches up once on return", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });
    vi.mocked(api.getMetrics).mockResolvedValue(processedOnly);
    const pollMs = 8000; // the default Settings poll interval
    const calls = () => vi.mocked(api.getMetrics).mock.calls;

    renderMetrics(<MetricsView />);
    await screen.findByText("Tasks processed /s");

    // Visible: every poll interval moves the window and fetches it.
    let before = calls().length;
    await vi.advanceTimersByTimeAsync(pollMs);
    await vi.waitFor(() => expect(calls().length).toBe(before + 1));
    // The live window doesn't write the URL on every move.
    expect(search()).toBe("");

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
