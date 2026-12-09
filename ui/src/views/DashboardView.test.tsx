import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import * as api from "../api";
import { Queue } from "../api";
import { createAppTheme } from "../theme";
import { queryClient } from "../queryClient";
import { SettingsProvider } from "../settings";
import { NotificationsProvider } from "../notifications";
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
vi.mock("../components/ProcessedTasksChart", () =>
  chartStub("processed-tasks-chart")
);
vi.mock("../components/DailyStatsChart", () =>
  chartStub("daily-stats-chart")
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
  settings: Record<string, unknown> = { dailyStatsChartType: "today" }
) {
  // The app's shared client, because invalidateQueue works on it; it is
  // emptied before every test.
  localStorage.setItem("asynqmon:state", JSON.stringify({ settings }));
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          {/* Inside the theme, as in App.tsx: the snackbar uses it. */}
          <NotificationsProvider>
            <MemoryRouter>
              <DashboardView />
            </MemoryRouter>
          </NotificationsProvider>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

// The action buttons of a queue's row appear on hover over its last cell.
async function hoverActions(qname: string) {
  const link = await screen.findByRole("link", { name: qname });
  const row = link.closest("tr")!;
  const cells = within(row).getAllByRole("cell");
  fireEvent.mouseEnter(cells[cells.length - 1]);
  return within(row);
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
  it("lists the queues from the queue list", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ queue: "critical", size: 12 }), queue()],
    });
    renderDashboard();
    const link = await screen.findByRole("link", { name: "critical" });
    expect(within(link.closest("tr")!).getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "default" })).toBeInTheDocument();
  });

  it("pauses a queue, refetches the list and says so", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue()] })
      .mockResolvedValue({ queues: [queue({ paused: true })] });
    mocked.pauseQueue.mockResolvedValue();
    renderDashboard();
    const row = await hoverActions("default");
    fireEvent.click(row.getByRole("button", { name: "Pause" }));
    expect(await screen.findByText('Queue "default" paused')).toBeInTheDocument();
    expect(mocked.pauseQueue).toHaveBeenCalledWith("default");
    expect(await row.findByText("paused")).toBeInTheDocument();
  });

  it("resumes a paused queue, refetches the list and says so", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ paused: true })] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.resumeQueue.mockResolvedValue();
    renderDashboard();
    const row = await hoverActions("default");
    fireEvent.click(row.getByRole("button", { name: "Resume" }));
    expect(
      await screen.findByText('Queue "default" resumed')
    ).toBeInTheDocument();
    expect(mocked.resumeQueue).toHaveBeenCalledWith("default");
    expect(await row.findByText("run")).toBeInTheDocument();
  });

  it("deletes a queue only once the dialog is confirmed", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ queue: "low" }), queue()] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.deleteQueue.mockResolvedValue();
    renderDashboard();
    const row = await hoverActions("low");
    fireEvent.click(row.getByRole("button", { name: "Delete" }));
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
    const row = await hoverActions("default");
    fireEvent.click(row.getByRole("button", { name: "Delete" }));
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
    const row = await hoverActions("default");
    fireEvent.click(row.getByRole("button", { name: "Pause" }));
    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      'Could not pause queue "default": redis is down'
    );
    expect(row.getByText("run")).toBeInTheDocument();
    // The button is usable again once the request has failed.
    expect(row.getByRole("button", { name: "Pause" })).toBeEnabled();
    expect(screen.queryByText(/Could not retrieve/)).not.toBeInTheDocument();
  });

  it("can't fire an action twice while it is pending", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue()] });
    const request = deferred();
    mocked.pauseQueue.mockReturnValue(request.promise);
    renderDashboard();
    const row = await hoverActions("default");
    const pause = row.getByRole("button", { name: "Pause" });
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

  it("shows an error alert when the queue list fails", async () => {
    mocked.listQueues.mockRejectedValue(httpError(500, "boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderDashboard();
    expect(
      await screen.findByText(/Could not retrieve queues live data/)
    ).toBeInTheDocument();
  });

  it("charts the queue sizes from the queue list", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ pending: 4, retry: 2 })],
    });
    renderDashboard();
    await screen.findByRole("link", { name: "default" });
    const { data } = chartProps("queue-size-chart");
    expect(data).toEqual([
      expect.objectContaining({ queue: "default", pending: 4, retry: 2 }),
    ]);
  });

  it("charts today's processed counts from the queue list", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ processed: 10, failed: 3 })],
    });
    renderDashboard({ dailyStatsChartType: "today" });
    await screen.findByRole("link", { name: "default" });
    expect(chartProps("processed-tasks-chart").data).toEqual([
      { queue: "default", succeeded: 7, failed: 3 },
    ]);
    expect(screen.queryByTestId("daily-stats-chart")).not.toBeInTheDocument();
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
    renderDashboard({ dailyStatsChartType: "today" });
    await screen.findByTestId("processed-tasks-chart");
    fireEvent.click(screen.getByRole("button", { name: "select option" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Last 30d" })
    );
    await waitFor(() =>
      expect(chartProps("daily-stats-chart").numDays).toBe(30)
    );
    expect(chartProps("daily-stats-chart").data.default).toHaveLength(1);
    expect(
      screen.queryByTestId("processed-tasks-chart")
    ).not.toBeInTheDocument();
    // The choice is a saved setting.
    expect(
      JSON.parse(localStorage.getItem("asynqmon:state")!).settings
        .dailyStatsChartType
    ).toBe("last-30d");
  });

  it("reloads the daily stats when the set of queues changes", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ queue: "low" }), queue()] })
      .mockResolvedValue({ queues: [queue()] });
    mocked.deleteQueue.mockResolvedValue();
    renderDashboard({ dailyStatsChartType: "last-7d" });
    await waitFor(() => expect(mocked.listQueueStats).toHaveBeenCalledTimes(1));
    const row = await hoverActions("low");
    fireEvent.click(row.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete queue" }));
    await waitFor(() => expect(mocked.listQueueStats).toHaveBeenCalledTimes(2));
  });

  it("refuses to delete a non-empty queue", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue({ size: 3 })] });
    renderDashboard();
    const row = await hoverActions("default");
    fireEvent.click(row.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Queue default is not empty");
    expect(
      within(dialog).queryByRole("button", { name: /Delete/ })
    ).not.toBeInTheDocument();
  });
});
