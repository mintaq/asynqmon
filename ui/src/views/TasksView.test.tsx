import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import * as api from "../api";
import { Queue, TaskInfo } from "../api";
import { createAppTheme } from "../theme";
import { paths } from "../paths";
import { queryKeys } from "../queryKeys";
import { queryClient } from "../queryClient";
import store from "../store";
import { SettingsProvider } from "../settings";
import { NotificationsProvider } from "../notifications";
import { ReduxNotifications } from "../reduxNotifications";
import TasksView from "./TasksView";

vi.mock("../api");

const mocked = vi.mocked(api);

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

function task(id: string, overrides: Partial<TaskInfo> = {}): TaskInfo {
  return {
    id,
    queue: "default",
    type: "email:send",
    payload: "{}",
    state: "pending",
    start_time: "-",
    max_retry: 25,
    retried: 0,
    last_failed_at: "",
    error_message: "",
    next_process_at: "",
    timeout_seconds: 0,
    deadline: "-",
    group: "",
    completed_at: "",
    result: "",
    ttl_seconds: 0,
    is_orphaned: false,
    ...overrides,
  };
}

// pollIntervalSec is the Settings poll interval; the default (8s) never
// fires during a test.
function renderQueuePage(url: string, pollIntervalSec = 8) {
  // The app's shared client, because invalidateQueue works on it; it is
  // emptied before every test, so each test starts with a fresh cache.
  const client = queryClient;
  // SettingsProvider reads the saved settings (key and format in
  // settings.tsx); the rows per page stay at the default, 20.
  localStorage.setItem(
    "asynqmon:state",
    JSON.stringify({ settings: { pollInterval: pollIntervalSec } })
  );
  // The app's store, for the task action thunks and their notifications.
  render(
    <QueryClientProvider client={client}>
      <Provider store={store}>
        <SettingsProvider>
          <NotificationsProvider>
            <ReduxNotifications />
            <ThemeProvider theme={createAppTheme("light")}>
              <MemoryRouter initialEntries={[url]}>
                <Routes>
                  <Route path={paths.QUEUE_DETAILS} element={<TasksView />} />
                </Routes>
              </MemoryRouter>
            </ThemeProvider>
          </NotificationsProvider>
        </SettingsProvider>
      </Provider>
    </QueryClientProvider>
  );
  return { client };
}

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  vi.resetAllMocks();
  mocked.listQueues.mockResolvedValue({ queues: [queue()] });
});

describe("TasksView", () => {
  it.each([
    ["active", mocked.listActiveTasks],
    ["pending", mocked.listPendingTasks],
    ["scheduled", mocked.listScheduledTasks],
    ["retry", mocked.listRetryTasks],
    ["archived", mocked.listArchivedTasks],
    ["completed", mocked.listCompletedTasks],
  ] as const)(
    "lists the first page of %s tasks under the tasksPage key",
    async (state, listFn) => {
      listFn.mockResolvedValue({
        tasks: [task(`${state}01`, { state })],
        stats: queue(),
      });
      const { client } = renderQueuePage(`/queues/default?status=${state}`);

      expect(await screen.findByText(`${state}01`)).toBeInTheDocument();
      expect(listFn).toHaveBeenCalledWith("default", { page: 1, size: 20 });
      expect(
        client.getQueryData(
          queryKeys.tasksPage("default", state, { page: 1, size: 20 })
        )
      ).toBeDefined();
    }
  );

  it("keeps the current page on screen while the next one loads", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue({ pending: 25 })] });
    let resolvePage2: (r: api.ListTasksResponse) => void = () => {};
    mocked.listPendingTasks.mockImplementation((_qname, pageOpts) =>
      pageOpts?.page === 2
        ? new Promise((resolve) => (resolvePage2 = resolve))
        : Promise.resolve({ tasks: [task("firstpage")], stats: queue() })
    );
    renderQueuePage("/queues/default?status=pending");
    expect(await screen.findByText("firstpage")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "next page" })).toBeEnabled()
    );

    fireEvent.click(screen.getByRole("button", { name: "next page" }));

    await waitFor(() =>
      expect(mocked.listPendingTasks).toHaveBeenCalledWith("default", {
        page: 2,
        size: 20,
      })
    );
    expect(screen.getByText("firstpage")).toBeInTheDocument();
    expect(screen.queryByText(/No pending tasks/)).not.toBeInTheDocument();

    resolvePage2({ tasks: [task("secondpage")], stats: queue() });
    expect(await screen.findByText("secondpage")).toBeInTheDocument();
    expect(screen.queryByText("firstpage")).not.toBeInTheDocument();
  });

  it("shows the banner and tab counts of the latest queue list poll", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({
        queues: [queue({ size: 3, pending: 3 }), queue({ queue: "other" })],
      })
      .mockResolvedValue({
        queues: [queue({ size: 9, pending: 7, retry: 2 })],
      });
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    // A 50 ms poll interval.
    renderQueuePage("/queues/default?status=pending", 0.05);

    const queueSize = () =>
      within(screen.getByText("Queue size").parentElement!).getByText(/\d+/);
    expect(
      await screen.findByRole("button", { name: "Pending 3" })
    ).toBeInTheDocument();
    expect(queueSize()).toHaveTextContent("3");

    expect(
      await screen.findByRole("button", { name: "Pending 7" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry 2" })).toBeInTheDocument();
    expect(queueSize()).toHaveTextContent("9");
  });

  it("lists the tasks of the aggregation group the user selects", async () => {
    mocked.listGroups.mockResolvedValue({
      stats: queue(),
      groups: [
        { group: "groupa", size: 1 },
        { group: "groupb", size: 2 },
      ],
    });
    mocked.listAggregatingTasks.mockResolvedValue({
      tasks: [task("aggregating01", { state: "aggregating", group: "groupb" })],
      stats: queue(),
      groups: [],
    });
    const { client } = renderQueuePage("/queues/default?status=aggregating");
    expect(await screen.findByText("Please select group")).toBeInTheDocument();
    expect(mocked.listAggregatingTasks).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Select group" }), {
      key: "ArrowDown",
    });
    fireEvent.click(await screen.findByRole("option", { name: /groupb/ }));

    expect(await screen.findByText("aggregating01")).toBeInTheDocument();
    expect(mocked.listAggregatingTasks).toHaveBeenCalledWith(
      "default",
      "groupb",
      { page: 1, size: 20 }
    );
    expect(
      client.getQueryData(
        queryKeys.aggregatingTasksPage("default", "groupb", {
          page: 1,
          size: 20,
        })
      )
    ).toBeDefined();
    expect(client.getQueryData(queryKeys.groups("default"))).toBeDefined();
  });

  // Task actions still run as Redux thunks (until #24); the table refetches
  // the queue's queries once one resolves.
  it("refetches the list and the counts after a task action", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ size: 2, pending: 2 })] })
      .mockResolvedValue({ queues: [queue({ size: 1, pending: 1 })] });
    mocked.listPendingTasks
      .mockResolvedValueOnce({
        tasks: [task("pending01"), task("pending02")],
        stats: queue(),
      })
      .mockResolvedValue({ tasks: [task("pending02")], stats: queue() });
    mocked.deletePendingTask.mockResolvedValue();
    renderQueuePage("/queues/default?status=pending");
    expect(await screen.findByText("pending01")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Pending 2" })
    ).toBeInTheDocument();

    const row = screen.getByText("pending01").closest("tr")!;
    fireEvent.mouseEnter(within(row).getAllByRole("cell").at(-1)!);
    fireEvent.click(within(row).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByText("pending01")).not.toBeInTheDocument()
    );
    expect(mocked.deletePendingTask).toHaveBeenCalledWith(
      "default",
      "pending01"
    );
    expect(screen.getByText("pending02")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Pending 1" })
    ).toBeInTheDocument();
    expect(screen.getByText("Pending task deleted")).toBeInTheDocument();
  });
});
