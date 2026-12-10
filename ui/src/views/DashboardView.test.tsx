import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import * as api from "../api";
import { Queue } from "../api";
import { createAppTheme } from "../theme";
import { queryClient } from "../queryClient";
import { queryKeys } from "../queryKeys";
import { renderView } from "../testing";
import DashboardView from "./DashboardView";

vi.mock("../api");

// recharts draws nothing in jsdom (every container measures 0x0), so each
// chart is replaced by its props: the test checks what the dashboard hands
// to the charts, not how recharts draws them.
function chartStub(name: string) {
  return {
    default: (props: object) => (
      <pre data-testid={name}>{JSON.stringify(props)}</pre>
    ),
  };
}
vi.mock("../components/QueueSizeChart", () => chartStub("queue-size-chart"));
vi.mock("../components/DailyStatsChart", () =>
  chartStub("daily-stats-chart")
);
vi.mock("../components/ProcessedTodayChart", () =>
  chartStub("processed-today-chart")
);

function chartProps(testId: string) {
  return JSON.parse(screen.getByTestId(testId).textContent!);
}

const mocked = vi.mocked(api);

// recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function queue(overrides: Partial<Queue> = {}): Queue {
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

// A promise the test settles by hand, to look at the page mid-request.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function httpError(status: number, data: string) {
  return Object.assign(new Error(data), {
    isAxiosError: true,
    response: { status, statusText: "", data },
  });
}

function renderDashboard(
  settings: Record<string, unknown> = { dailyStatsChartType: "last-7d" }
) {
  // The app's shared client, because invalidateQueue works on it; it is
  // emptied before every test.
  localStorage.setItem("asynqmon:state", JSON.stringify({ settings }));
  return renderView(<DashboardView />, {
    client: queryClient,
    notifications: true,
  });
}

// The row of a queue in the queues table. Its action buttons are always
// visible, not only on hover.
async function queueRow(qname: string) {
  const table = await screen.findByRole("table", { name: "Queues" });
  const link = await within(table).findByRole("link", { name: qname });
  return within(link.closest("tr")!);
}

// The queue names in the table, top to bottom.
function queueOrder() {
  const table = screen.getByRole("table", { name: "Queues" });
  return within(table)
    .getAllByRole("rowheader")
    .map((cell) => cell.textContent?.replace("Paused", ""))
    .filter((name) => name !== "Total");
}

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  window.READ_ONLY = false;
  mocked.listQueueStats.mockResolvedValue({ stats: {} });
});

describe("DashboardView", () => {
  it("sums every queue into the totals strip", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({ queue: "critical", size: 10, pending: 6, active: 1, retry: 1, archived: 2, processed: 3, failed: 1 }),
        queue({ size: 110, pending: 71, active: 3, retry: 3, archived: 6, processed: 10, failed: 6 }),
      ],
    });
    renderDashboard();
    const kpi = async (name: string) => screen.findByRole("group", { name });
    expect(await kpi("Total tasks")).toHaveTextContent("120");
    expect(await kpi("Total tasks")).toHaveTextContent("77 pending · 4 active");
    expect(await kpi("Retry")).toHaveTextContent("4");
    expect(await kpi("Archived")).toHaveTextContent("8");
    expect(await kpi("Processed today")).toHaveTextContent("13");
    expect(await kpi("Processed today")).toHaveTextContent("6 succeeded");
    expect(await kpi("Failed today")).toHaveTextContent("7");
    expect(await kpi("Failed today")).toHaveTextContent("53.8% error rate");
  });

  it("draws retry and archived in their state colours only when non-zero", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ retry: 2, archived: 0 })],
    });
    renderDashboard();
    const tones = createAppTheme("light").palette.taskStates;
    const value = async (name: string) =>
      within(await screen.findByRole("group", { name })).getByTestId("kpi-value");
    expect(await value("Retry")).toHaveStyle({ color: tones.retry.fg });
    expect(await value("Archived")).not.toHaveStyle({ color: tones.archived.fg });
  });

  it("lists the queues from the queue list", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({
          queue: "critical",
          size: 12,
          display_latency: "1m2s",
          memory_usage_bytes: 6590,
          processed: 3,
          failed: 1,
        }),
        queue(),
      ],
    });
    renderDashboard();
    const row = await queueRow("critical");
    expect(row.getByRole("link", { name: "critical" })).toHaveAttribute(
      "href",
      "/queues/critical"
    );
    const cells = row.getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(
      expect.arrayContaining(["12", "1m2s", "6.59 kB", "3", "1", "33.3%"])
    );
    expect(await queueRow("default")).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Queues" })
    ).toHaveTextContent(/Queues\s*2/);
  });

  it("marks a paused queue and counts it in the panel title", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ queue: "reports", paused: true }), queue()],
    });
    renderDashboard();
    expect((await queueRow("reports")).getByText("Paused")).toBeInTheDocument();
    expect((await queueRow("default")).queryByText("Paused")).toBeNull();
    expect(screen.getByRole("region", { name: "Queues" })).toHaveTextContent(
      "2 · 1 paused"
    );
  });

  it("splits each queue by state, each segment a link to its tab", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ queue: "critical", pending: 4, retry: 2 })],
    });
    renderDashboard();
    const row = await queueRow("critical");
    const bar = row.getByRole("group", { name: "critical by state" });
    expect(
      within(bar).getByRole("link", { name: "Retry: 2 tasks" })
    ).toHaveAttribute("href", "/queues/critical?status=retry");
  });

  it("ends the table with a total row", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({ queue: "critical", size: 10, memory_usage_bytes: 1000, processed: 3, failed: 1 }),
        queue({ size: 110, memory_usage_bytes: 500, processed: 10, failed: 6 }),
      ],
    });
    renderDashboard();
    const table = await screen.findByRole("table", { name: "Queues" });
    const total = within(table).getByRole("rowheader", { name: "Total" }).closest("tr")!;
    const cells = within(total).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(
      expect.arrayContaining(["120", "1.5 kB", "13", "7", "53.8%"])
    );
  });

  describe("sorting, as in v0.7.2", () => {
    const sortable = [
      queue({ queue: "b", size: 5, latency_msec: 30, memory_usage_bytes: 10, processed: 10, failed: 1 }),
      queue({ queue: "c", size: 1, latency_msec: 10, memory_usage_bytes: 30, processed: 0, failed: 0 }),
      queue({ queue: "a", size: 9, latency_msec: 20, memory_usage_bytes: 20, processed: 4, failed: 2 }),
    ];
    const header = (name: string) =>
      screen.getByRole("columnheader", { name: new RegExp(`^${name}`) });

    it("sorts by queue name at first, and says so on the header", async () => {
      mocked.listQueues.mockResolvedValue({ queues: sortable });
      renderDashboard();
      await queueRow("a");
      expect(queueOrder()).toEqual(["a", "b", "c"]);
      expect(header("Queue")).toHaveAttribute("aria-sort", "ascending");
      expect(header("Size")).not.toHaveAttribute("aria-sort");
    });

    it("flips the direction when the sorted column is clicked again", async () => {
      mocked.listQueues.mockResolvedValue({ queues: sortable });
      renderDashboard();
      await queueRow("a");
      fireEvent.click(within(header("Queue")).getByRole("button"));
      expect(queueOrder()).toEqual(["c", "b", "a"]);
      expect(header("Queue")).toHaveAttribute("aria-sort", "descending");
    });

    it.each([
      ["Size", ["c", "b", "a"]],
      ["Latency", ["c", "a", "b"]],
      ["Memory", ["b", "a", "c"]],
      ["Processed", ["c", "a", "b"]],
      ["Failed", ["c", "b", "a"]],
      // c processed nothing: no error rate, below 0%.
      ["Err %", ["c", "b", "a"]],
    ])(
      "sorts by %s in the current direction",
      async (column, order) => {
        mocked.listQueues.mockResolvedValue({ queues: sortable });
        renderDashboard();
        await queueRow("a");
        fireEvent.click(within(header(column)).getByRole("button"));
        expect(queueOrder()).toEqual(order);
        expect(header(column)).toHaveAttribute("aria-sort", "ascending");
        expect(header("Queue")).not.toHaveAttribute("aria-sort");
        fireEvent.click(within(header(column)).getByRole("button"));
        expect(queueOrder()).toEqual([...order].reverse());
      }
    );

    it("lists the queues in both charts in the table's order", async () => {
      mocked.listQueues.mockResolvedValue({ queues: sortable });
      renderDashboard({ dailyStatsChartType: "today" });
      await queueRow("a");
      const chartOrder = (testId: string) =>
        chartProps(testId).data.map((q: { queue: string }) => q.queue);
      expect(chartOrder("queue-size-chart")).toEqual(["a", "b", "c"]);
      expect(chartOrder("processed-today-chart")).toEqual(["a", "b", "c"]);
      fireEvent.click(within(header("Size")).getByRole("button"));
      expect(chartOrder("queue-size-chart")).toEqual(["c", "b", "a"]);
      expect(chartOrder("processed-today-chart")).toEqual(["c", "b", "a"]);
    });

    it("keeps the total row last", async () => {
      mocked.listQueues.mockResolvedValue({ queues: sortable });
      renderDashboard();
      await queueRow("a");
      fireEvent.click(within(header("Queue")).getByRole("button"));
      const rows = within(
        screen.getByRole("table", { name: "Queues" })
      ).getAllByRole("row");
      expect(rows[rows.length - 1]).toHaveTextContent(/^Total/);
    });
  });

  it("pauses a queue, refetches the list and says so", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue()] })
      .mockResolvedValue({ queues: [queue({ paused: true })] });
    mocked.pauseQueue.mockResolvedValue();
    renderDashboard();
    const row = await queueRow("default");
    fireEvent.click(row.getByRole("button", { name: "Pause queue default" }));
    expect(await screen.findByText('Queue "default" paused')).toBeInTheDocument();
    expect(mocked.pauseQueue).toHaveBeenCalledWith("default");
    expect(await row.findByText("Paused")).toBeInTheDocument();
    expect(
      row.getByRole("button", { name: "Resume queue default" })
    ).toBeInTheDocument();
  });

  it("resumes a paused queue, refetches the list and says so", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ paused: true })] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.resumeQueue.mockResolvedValue();
    renderDashboard();
    const row = await queueRow("default");
    fireEvent.click(row.getByRole("button", { name: "Resume queue default" }));
    expect(
      await screen.findByText('Queue "default" resumed')
    ).toBeInTheDocument();
    expect(mocked.resumeQueue).toHaveBeenCalledWith("default");
    await waitFor(() => expect(row.queryByText("Paused")).toBeNull());
  });

  it("deletes a queue only once the dialog is confirmed", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ queue: "low" }), queue()] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.deleteQueue.mockResolvedValue();
    renderDashboard();
    const row = await queueRow("low");
    fireEvent.click(row.getByRole("button", { name: "Delete queue low" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Delete queue low?");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(mocked.deleteQueue).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete queue" }));
    expect(await screen.findByText('Queue "low" deleted')).toBeInTheDocument();
    expect(mocked.deleteQueue).toHaveBeenCalledWith("low");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "low" })
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "default" })).toBeInTheDocument();
  });

  it("does not delete when the dialog is cancelled", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    renderDashboard();
    const row = await queueRow("default");
    fireEvent.click(row.getByRole("button", { name: "Delete queue default" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(mocked.deleteQueue).not.toHaveBeenCalled();
  });

  it("says so when an action fails and keeps the table", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    mocked.pauseQueue.mockRejectedValue(httpError(500, "redis is down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderDashboard();
    const row = await queueRow("default");
    fireEvent.click(row.getByRole("button", { name: "Pause queue default" }));
    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      'Could not pause queue "default": redis is down'
    );
    expect(row.queryByText("Paused")).toBeNull();
    // The button is usable again once the request has failed.
    expect(row.getByRole("button", { name: "Pause queue default" })).toBeEnabled();
    expect(screen.queryByText(/Could not retrieve/)).not.toBeInTheDocument();
  });

  it("can't fire an action twice while it is pending", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    const request = deferred();
    mocked.pauseQueue.mockReturnValue(request.promise);
    renderDashboard();
    const row = await queueRow("default");
    const pause = row.getByRole("button", { name: "Pause queue default" });
    fireEvent.click(pause);
    await waitFor(() => expect(pause).toBeDisabled());
    fireEvent.click(pause);
    expect(mocked.pauseQueue).toHaveBeenCalledTimes(1);
    request.resolve();
    await screen.findByText('Queue "default" paused');
    await waitFor(() => expect(pause).toBeEnabled());
  });

  it("shows no actions in read-only mode", async () => {
    window.READ_ONLY = true;
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    renderDashboard();
    await screen.findByRole("link", { name: "default" });
    expect(
      screen.queryByRole("columnheader", { name: "Actions" })
    ).not.toBeInTheDocument();
    expect(screen.queryAllByRole("button", { name: /Pause|Delete/ })).toEqual(
      []
    );
  });

  it("shows a load error in the queues panel when the list never loaded", async () => {
    mocked.listQueues.mockRejectedValue(httpError(500, "boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderDashboard();
    const panel = screen.getByRole("region", { name: "Queues" });
    expect(await within(panel).findByRole("alert")).toHaveTextContent(
      "Could not retrieve queues live data: boom"
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Total tasks" })).toBeNull();
  });

  it("keeps the data on screen when a later poll fails, and says how old it is", async () => {
    mocked.listQueues.mockResolvedValueOnce({
      queues: [queue({ queue: "critical", size: 12 })],
    });
    renderDashboard();
    await queueRow("critical");
    mocked.listQueues.mockRejectedValue(httpError(500, "redis is down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.queues() }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Could not refresh: redis is down · showing data from/
    );
    expect((await queueRow("critical")).getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Total tasks" })).toHaveTextContent("12");
    expect(screen.queryByText(/Could not retrieve/)).toBeNull();
  });

  it("says when there is no queue yet", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [] });
    renderDashboard();
    expect(await screen.findByText("No queues yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("charts the queue sizes from the queue list", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ pending: 4, retry: 2 })],
    });
    renderDashboard();
    await screen.findByRole("region", { name: "Queue size by state" });
    const { data } = chartProps("queue-size-chart");
    expect(data).toEqual([
      expect.objectContaining({ queue: "default", pending: 4, retry: 2 }),
    ]);
  });

  it("charts today's succeeded and failed tasks by queue, as v0.7.2's \"today\"", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({ queue: "default", processed: 9, failed: 2 }),
        queue({ queue: "low", processed: 0, failed: 0 }),
      ],
    });
    renderDashboard({ dailyStatsChartType: "today" });

    const panel = await screen.findByRole("region", {
      name: "Processed / failed today",
    });
    await waitFor(() =>
      expect(chartProps("processed-today-chart")).toEqual({
        data: [
          { queue: "default", succeeded: 7, failed: 2 },
          { queue: "low", succeeded: 0, failed: 0 },
        ],
      })
    );
    expect(screen.queryByTestId("daily-stats-chart")).toBeNull();
    expect(within(panel).getByRole("button", { name: "Today" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it.each([
    ["last-7d", 7],
    ["last-30d", 30],
    ["last-90d", 90],
  ])(
    "charts the daily stats over %s, with today's counts from the queue list",
    async (key, numDays) => {
      mocked.listQueues.mockResolvedValue({
        queues: [
          queue({
            processed: 9,
            failed: 2,
            timestamp: "2026-12-08T10:00:00Z",
          }),
        ],
      });
      mocked.listQueueStats.mockResolvedValue({
        stats: {
          default: [
            { queue: "default", date: "2026-12-07", processed: 4, failed: 1 },
            { queue: "default", date: "2026-12-08", processed: 5, failed: 1 },
          ],
        },
      });
      renderDashboard({ dailyStatsChartType: key });
      await waitFor(() =>
        expect(chartProps("daily-stats-chart")).toEqual({
          numDays,
          data: {
            default: [
              { queue: "default", date: "2026-12-07", processed: 4, failed: 1 },
              { queue: "default", date: "2026-12-08", processed: 9, failed: 2 },
            ],
          },
        })
      );
    }
  );

  it("switches the processed chart when another range is picked", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    mocked.listQueueStats.mockResolvedValue({
      stats: {
        default: [
          { queue: "default", date: "2026-11-01", processed: 4, failed: 1 },
        ],
      },
    });
    renderDashboard({ dailyStatsChartType: "last-7d" });
    const panel = await screen.findByRole("region", {
      name: "Processed / failed per day",
    });
    expect(
      within(panel)
        .getAllByRole("button")
        .map((b) => b.textContent)
    ).toEqual(["Today", "7d", "30d", "90d"]);
    fireEvent.click(within(panel).getByRole("button", { name: "30d" }));
    await waitFor(() =>
      expect(chartProps("daily-stats-chart").numDays).toBe(30)
    );
    expect(chartProps("daily-stats-chart").data.default).toHaveLength(1);
    expect(within(panel).getByRole("button", { name: "30d" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    // The choice is a saved setting.
    expect(
      JSON.parse(localStorage.getItem("asynqmon:state")!).settings
        .dailyStatsChartType
    ).toBe("last-30d");

    // Today is saved as v0.7.2 saved it.
    fireEvent.click(within(panel).getByRole("button", { name: "Today" }));
    expect(await screen.findByTestId("processed-today-chart")).toBeInTheDocument();
    expect(screen.queryByTestId("daily-stats-chart")).toBeNull();
    expect(
      JSON.parse(localStorage.getItem("asynqmon:state")!).settings
        .dailyStatsChartType
    ).toBe("today");
  });

  it("charts nothing while there is no queue", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [] });
    renderDashboard();
    await screen.findByText("No queues yet");
    expect(screen.queryByTestId("queue-size-chart")).toBeNull();
    expect(screen.queryByTestId("daily-stats-chart")).toBeNull();
  });

  it("reloads the daily stats when the set of queues changes", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ queue: "low" }), queue()] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.deleteQueue.mockResolvedValue();
    renderDashboard({ dailyStatsChartType: "last-7d" });
    await waitFor(() => expect(mocked.listQueueStats).toHaveBeenCalledTimes(1));
    const row = await queueRow("low");
    fireEvent.click(row.getByRole("button", { name: "Delete queue low" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete queue" }));
    await waitFor(() => expect(mocked.listQueueStats).toHaveBeenCalledTimes(2));
  });

  it("refuses to delete a non-empty queue", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue({ size: 3 })] });
    renderDashboard();
    const row = await queueRow("default");
    fireEvent.click(row.getByRole("button", { name: "Delete queue default" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Queue default is not empty");
    expect(
      within(dialog).queryByRole("button", { name: /Delete/ })
    ).not.toBeInTheDocument();
  });
});
