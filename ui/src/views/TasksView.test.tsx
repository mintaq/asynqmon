import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  fireEvent,
  getDefaultNormalizer,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes, useParams } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import * as api from "../api";
import { Queue, TaskInfo } from "../api";
import { createAppTheme } from "../theme";
import { tokens } from "../theme/tokens";
import { paths } from "../paths";
import { TaskState } from "../types/taskState";
import { queryKeys } from "../queryKeys";
import { queryClient } from "../queryClient";
import { SettingsProvider } from "../settings";
import { NotificationsProvider } from "../notifications";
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

// TaskPageStub stands for the task page, to see where a link leads.
function TaskPageStub() {
  const { taskId } = useParams();
  return <div>task page {taskId}</div>;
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
  render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          {/* Inside the theme, as in App.tsx: the snackbar uses it. */}
          <NotificationsProvider>
            <MemoryRouter initialEntries={[url]}>
              <Routes>
                <Route path={paths.QUEUE_DETAILS} element={<TasksView />} />
                <Route path={paths.TASK_DETAILS} element={<TaskPageStub />} />
              </Routes>
              {/* The sidebar's jump to another queue, on the same tab. */}
              <Link to={`/queues/other?status=${new URLSearchParams(url.split("?")[1]).get("status") ?? ""}`}>
                Jump to other
              </Link>
            </MemoryRouter>
          </NotificationsProvider>
        </ThemeProvider>
      </SettingsProvider>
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
      expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled()
    );

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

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
      within(screen.getByRole("list", { name: "Queue stats" })).getAllByRole(
        "listitem"
      )[0];
    expect(
      await screen.findByRole("link", { name: "Pending 3" })
    ).toBeInTheDocument();
    expect(queueSize()).toHaveTextContent("Size3");

    expect(
      await screen.findByRole("link", { name: "Pending 7" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retry 2" })).toBeInTheDocument();
    expect(queueSize()).toHaveTextContent("Size9");
  });

  it("links each state's tab, the current one marked", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue({ active: 1, retry: 1234 })],
    });
    mocked.listRetryTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/default?status=retry");

    const tabs = screen.getByRole("navigation", { name: "Task states" });
    expect(
      await within(tabs).findByRole("link", { name: "Retry 1,234" })
    ).toHaveAttribute("aria-current", "page");
    const links = within(tabs).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Active 1",
      "Pending 0",
      "Aggregating 0",
      "Scheduled 0",
      "Retry 1,234",
      "Archived 0",
      "Completed 0",
    ]);
    expect(links[0]).toHaveAttribute("href", "/queues/default?status=active");
    expect(links[0]).not.toHaveAttribute("aria-current");
  });

  it("opens the active tab for a missing or unknown status", async () => {
    mocked.listActiveTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/default?status=nosuchstate");

    const tabs = screen.getByRole("navigation", { name: "Task states" });
    expect(
      await within(tabs).findByRole("link", { name: /^Active/ })
    ).toHaveAttribute("aria-current", "page");
    expect(mocked.listActiveTasks).toHaveBeenCalled();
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
    expect(await screen.findByText("Select a group")).toBeInTheDocument();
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

  it("drops the old group's rows and selection when the user switches group", async () => {
    mocked.listGroups.mockResolvedValue({
      stats: queue(),
      groups: [
        { group: "groupa", size: 1 },
        { group: "groupb", size: 1 },
      ],
    });
    const groupb = deferred<api.ListAggregatingTasksResponse>();
    mocked.listAggregatingTasks.mockImplementation(async (_q, group) =>
      group === "groupa"
        ? {
            tasks: [task("taska", { state: "aggregating", group })],
            stats: queue(),
            groups: [],
          }
        : groupb.promise
    );
    renderQueuePage("/queues/default?status=aggregating");

    await selectGroup("groupa");
    expect(await screen.findByText("taska")).toBeInTheDocument();
    selectRow("taska");
    expect(
      screen.getByRole("toolbar", { name: "Selected tasks" })
    ).toBeInTheDocument();

    await selectGroup("groupb");
    await waitFor(() =>
      expect(mocked.listAggregatingTasks).toHaveBeenCalledWith(
        "default",
        "groupb",
        { page: 1, size: 20 }
      )
    );
    // groupb is still loading: groupa's row and its selection are gone, so
    // no batch action can reach groupb with groupa's task IDs.
    expect(screen.queryByText("taska")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: "Selected tasks" })
    ).not.toBeInTheDocument();

    groupb.resolve({
      tasks: [task("taskb", { state: "aggregating", group: "groupb" })],
      stats: queue(),
      groups: [],
    });
    expect(await screen.findByText("taskb")).toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: "Selected tasks" })
    ).not.toBeInTheDocument();
  });

  it("starts another queue on its first page with nothing selected", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({ pending: 45 }),
        queue({ queue: "other", pending: 45 }),
      ],
    });
    const other = deferred<api.ListTasksResponse>();
    mocked.listPendingTasks.mockImplementation(async (qname) =>
      qname === "default"
        ? { tasks: [task("taska")], stats: queue() }
        : other.promise
    );
    renderQueuePage("/queues/default?status=pending");
    expect(await screen.findByText("taska")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    fireEvent.click(within(nav).getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(mocked.listPendingTasks).toHaveBeenCalledWith("default", {
        page: 2,
        size: 20,
      })
    );
    selectRow("taska");

    fireEvent.click(screen.getByRole("link", { name: "Jump to other" }));

    await waitFor(() =>
      expect(mocked.listPendingTasks).toHaveBeenCalledWith("other", {
        page: 1,
        size: 20,
      })
    );
    // other is still loading: default's row and its selection are gone, so
    // no batch action can reach other with default's task IDs.
    expect(screen.queryByText("taska")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: "Selected tasks" })
    ).not.toBeInTheDocument();
    expect(mocked.listPendingTasks).not.toHaveBeenCalledWith("other", {
      page: 2,
      size: 20,
    });
  });

  it("asks for a group again on another queue's aggregating tab", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [queue(), queue({ queue: "other" })],
    });
    mocked.listGroups.mockResolvedValue({
      stats: queue(),
      groups: [{ group: "g1", size: 1 }],
    });
    mocked.listAggregatingTasks.mockResolvedValue({
      tasks: [task("taska", { state: "aggregating", group: "g1" })],
      stats: queue(),
      groups: [],
    });
    renderQueuePage("/queues/default?status=aggregating");
    await selectGroup("g1");
    expect(await screen.findByText("taska")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Jump to other" }));

    expect(await screen.findByText("Select a group")).toBeInTheDocument();
    expect(screen.queryByText("taska")).not.toBeInTheDocument();
    expect(mocked.listAggregatingTasks).not.toHaveBeenCalledWith(
      "other",
      expect.anything(),
      expect.anything()
    );
  });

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
      await screen.findByRole("link", { name: "Pending 2" })
    ).toBeInTheDocument();

    clickRowAction("pending01", "Delete");
    confirmDialog("Delete");

    await waitFor(() =>
      expect(screen.queryByText("pending01")).not.toBeInTheDocument()
    );
    expect(mocked.deletePendingTask).toHaveBeenCalledWith(
      "default",
      "pending01"
    );
    expect(screen.getByText("pending02")).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: "Pending 1" })
    ).toBeInTheDocument();
    expect(screen.getByText("Pending task deleted")).toBeInTheDocument();
  });
});

describe("queue header", () => {
  it("names the queue in a mono h1 under a breadcrumb back to the queues", async () => {
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/default?status=pending");

    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("default");
    expect(h1).toHaveStyle({ fontFamily: tokens.typography.monoFontFamily });
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Queues" })).toHaveAttribute(
      "href",
      "/"
    );
  });

  it("shows the queue's size, latency, memory and today's counts", async () => {
    mocked.listQueues.mockResolvedValue({
      queues: [
        queue({
          size: 1234,
          display_latency: "1h4m23s",
          memory_usage_bytes: 46000,
          processed: 10,
          failed: 6,
        }),
      ],
    });
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/default?status=pending");

    const stats = await screen.findByRole("list", { name: "Queue stats" });
    expect(
      within(stats)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual([
      "Size1,234",
      "Latency1h4m23s",
      "Memory46 kB",
      "Processed today10",
      "Failed today6 (60.0%)",
    ]);
  });

  it("says when the queue doesn't exist", async () => {
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/nosuchqueue?status=pending");

    expect(
      await screen.findByText(/This queue does not exist/)
    ).toBeInTheDocument();
  });

  it("marks a paused queue and resumes it", async () => {
    mocked.listQueues
      .mockResolvedValueOnce({ queues: [queue({ paused: true })] })
      .mockResolvedValue({ queues: [queue({ paused: false })] });
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    mocked.resumeQueue.mockResolvedValue();
    renderQueuePage("/queues/default?status=pending");

    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(await within(h1).findByText("Paused")).toBeInTheDocument();
    expect(screen.getByText(/This queue is paused/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Resume queue" }));

    await waitFor(() =>
      expect(mocked.resumeQueue).toHaveBeenCalledWith("default")
    );
    expect(
      await screen.findByText('Queue "default" resumed')
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Pause queue" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/This queue is paused/)).not.toBeInTheDocument();
  });

  it("pauses a running queue", async () => {
    mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
    mocked.pauseQueue.mockResolvedValue();
    renderQueuePage("/queues/default?status=pending");

    fireEvent.click(await screen.findByRole("button", { name: "Pause queue" }));

    await waitFor(() =>
      expect(mocked.pauseQueue).toHaveBeenCalledWith("default")
    );
    expect(await screen.findByText('Queue "default" paused')).toBeInTheDocument();
  });

  it("offers no pause button in read-only mode", async () => {
    window.READ_ONLY = true;
    try {
      mocked.listPendingTasks.mockResolvedValue({ tasks: [], stats: queue() });
      renderQueuePage("/queues/default?status=pending");
      expect(await screen.findByRole("list", { name: "Queue stats" })).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /queue/ })
      ).not.toBeInTheDocument();
    } finally {
      window.READ_ONLY = false;
    }
  });
});

// selectGroup picks a group in the aggregating tab's group select.
async function selectGroup(name: string) {
  fireEvent.keyDown(
    await screen.findByRole("combobox", { name: "Select group" }),
    { key: "ArrowDown" }
  );
  fireEvent.click(
    await screen.findByRole("option", { name: new RegExp(name) })
  );
}

// A promise the test settles by hand, to look at the page mid-request.
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

// rowOf is the table row of the task.
function rowOf(taskId: string) {
  return screen.getByRole("link", { name: taskId }).closest("tr")!;
}

// rowAction is a row's action button: "Delete", "Run" ... named with the
// task's ID.
function rowAction(taskId: string, label: string) {
  return within(rowOf(taskId)).getByRole("button", {
    name: `${label} ${taskId}`,
  });
}

function clickRowAction(taskId: string, label: string) {
  fireEvent.click(rowAction(taskId, label));
}

// confirmDialog confirms the open dialog with its button named name.
function confirmDialog(name: string) {
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name }));
}

// batchAction is a button of the bar that shows while rows are selected.
function batchAction(label: string) {
  return within(
    screen.getByRole("toolbar", { name: "Selected tasks" })
  ).getByRole("button", { name: label });
}

// allAction is an item of the ⋯ menu ("Delete all 2"); open the menu first.
function allAction(label: string) {
  return screen.getByRole("menuitem", { name: new RegExp(`^${label} all`) });
}

// axiosError is what api.ts rejects with when the server answers with an
// error status: the server's message is the response body.
function axiosError(status: number, data: string) {
  return Object.assign(new Error(`Request failed with status ${status}`), {
    isAxiosError: true,
    response: { status, statusText: "", data },
  });
}

const listFnOf = {
  active: mocked.listActiveTasks,
  pending: mocked.listPendingTasks,
  scheduled: mocked.listScheduledTasks,
  retry: mocked.listRetryTasks,
  archived: mocked.listArchivedTasks,
  completed: mocked.listCompletedTasks,
  aggregating: mocked.listAggregatingTasks,
};

// openTab renders the queue page on state's tab with two tasks, "<state>01"
// and "<state>02", and on the aggregating tab selects group "g1" first.
async function openTab(state: TaskState) {
  const tasks = [task(`${state}01`, { state }), task(`${state}02`, { state })];
  mocked.listQueues.mockResolvedValue({ queues: [queue({ [state]: 2 })] });
  listFnOf[state].mockResolvedValue({ tasks, stats: queue(), groups: [] });
  mocked.listGroups.mockResolvedValue({
    stats: queue(),
    groups: [{ group: "g1", size: 2 }],
  });
  renderQueuePage(`/queues/default?status=${state}`);
  if (state === "aggregating") {
    fireEvent.keyDown(
      await screen.findByRole("combobox", { name: "Select group" }),
      { key: "ArrowDown" }
    );
    fireEvent.click(await screen.findByRole("option", { name: /g1/ }));
  }
  expect(await screen.findByText(`${state}01`)).toBeInTheDocument();
}

function selectRow(taskId: string) {
  fireEvent.click(
    within(rowOf(taskId)).getByRole("checkbox", { name: `Select task ${taskId}` })
  );
}

function allMenuButton() {
  return screen.getByRole("button", { name: /^Actions on all/ });
}

function openAllMenu() {
  fireEvent.click(allMenuButton());
}

type Form = "single" | "batch" | "all";
type ApiFn = keyof typeof api;

// Every action of every tab, in its three forms: the button, the api.ts
// function it calls with its arguments, what that function resolves to, and
// the notification (v0.7.2's exact text). The batch form acts on both rows.
const ids = ["01", "02"];
const actionCases: [TaskState, Form, string, ApiFn, unknown[], unknown, string | null][] = [];
function addCases(
  state: TaskState,
  label: string,
  fns: [ApiFn, ApiFn, ApiFn],
  batchField: string,
  messages: [string | null, string, string]
) {
  const qargs = state === "aggregating" ? ["default", "g1"] : ["default"];
  const batchIds = ids.map((n) => `${state}${n}`);
  actionCases.push(
    [state, "single", label, fns[0], [...qargs, `${state}01`], undefined, messages[0]],
    [state, "batch", label, fns[1], [...qargs, batchIds], { [batchField]: batchIds }, messages[1]],
    [state, "all", label, fns[2], qargs, {}, messages[2]]
  );
}
addCases("active", "Cancel", ["cancelActiveTask", "batchCancelActiveTasks", "cancelAllActiveTasks"], "canceled_ids",
  [null, "Cancelation signal sent to 2 tasks", "Cancelation signal sent to all tasks in default queue"]);
addCases("pending", "Delete", ["deletePendingTask", "batchDeletePendingTasks", "deleteAllPendingTasks"], "deleted_ids",
  ["Pending task deleted", "2 pending tasks deleted", "All pending tasks deleted"]);
addCases("pending", "Archive", ["archivePendingTask", "batchArchivePendingTasks", "archiveAllPendingTasks"], "archived_ids",
  ["Pending task is now archived", "2 pending tasks are now archived", "All pending tasks are now archived"]);
addCases("aggregating", "Delete", ["deleteAggregatingTask", "batchDeleteAggregatingTasks", "deleteAllAggregatingTasks"], "deleted_ids",
  ["Aggregating task deleted", "2 aggregating tasks deleted", "All tasks in group g1 deleted"]);
addCases("aggregating", "Archive", ["archiveAggregatingTask", "batchArchiveAggregatingTasks", "archiveAllAggregatingTasks"], "archived_ids",
  ["Aggregating task is now archived", "2 aggregating tasks are now archived", "All tasks in group g1 are now archived"]);
// The double space is v0.7.2's text, kept as it was.
addCases("aggregating", "Run", ["runAggregatingTask", "batchRunAggregatingTasks", "runAllAggregatingTasks"], "pending_ids",
  ["Aggregating task is now pending", "2 aggregating tasks are now pending", "All tasks in group g1  are now pending"]);
addCases("scheduled", "Delete", ["deleteScheduledTask", "batchDeleteScheduledTasks", "deleteAllScheduledTasks"], "deleted_ids",
  ["Scheduled task deleted", "2 scheduled tasks deleted", "All scheduled tasks deleted"]);
addCases("scheduled", "Archive", ["archiveScheduledTask", "batchArchiveScheduledTasks", "archiveAllScheduledTasks"], "archived_ids",
  ["Scheduled task is now archived", "2 scheduled tasks are now archived", "All scheduled tasks are now archived"]);
addCases("scheduled", "Run", ["runScheduledTask", "batchRunScheduledTasks", "runAllScheduledTasks"], "pending_ids",
  ["Scheduled task is now pending", "2 scheduled tasks are now pending", "All scheduled tasks are now pending"]);
addCases("retry", "Delete", ["deleteRetryTask", "batchDeleteRetryTasks", "deleteAllRetryTasks"], "deleted_ids",
  ["Retry task deleted", "2 retry tasks deleted", "All retry tasks deleted"]);
addCases("retry", "Archive", ["archiveRetryTask", "batchArchiveRetryTasks", "archiveAllRetryTasks"], "archived_ids",
  ["Retry task is now archived", "2 retry tasks are now archived", "All retry tasks are now archived"]);
addCases("retry", "Run", ["runRetryTask", "batchRunRetryTasks", "runAllRetryTasks"], "pending_ids",
  ["Retry task is now pending", "2 retry tasks are now pending", "All retry tasks are now pending"]);
addCases("archived", "Delete", ["deleteArchivedTask", "batchDeleteArchivedTasks", "deleteAllArchivedTasks"], "deleted_ids",
  ["Archived task deleted", "2 archived tasks deleted", "All archived tasks deleted"]);
addCases("archived", "Run", ["runArchivedTask", "batchRunArchivedTasks", "runAllArchivedTasks"], "pending_ids",
  ["Archived task is now pending", "2 archived tasks are now pending", "All archived tasks are now pending"]);
addCases("completed", "Delete", ["deleteCompletedTask", "batchDeleteCompletedTasks", "deleteAllCompletedTasks"], "deleted_ids",
  ["Completed task deleted", "2 completed tasks deleted", "All completed tasks deleted"]);

describe("task actions", () => {
  it.each(actionCases)(
    "%s tab, %s %s: calls %s, then refetches the queue",
    async (state, form, label, fnName, args, result, message) => {
      const fn = vi.mocked(api[fnName] as (...a: unknown[]) => Promise<unknown>);
      fn.mockResolvedValue(result);
      await openTab(state);
      const listCalls = mocked.listQueues.mock.calls.length;
      const pageCalls = listFnOf[state].mock.calls.length;

      if (form === "single") {
        clickRowAction(`${state}01`, label);
      } else if (form === "batch") {
        selectRow(`${state}01`);
        selectRow(`${state}02`);
        fireEvent.click(batchAction(label));
      } else {
        openAllMenu();
        expect(allAction(label)).toHaveTextContent(`${label} all 2`);
        fireEvent.click(allAction(label));
      }
      // A delete asks first.
      if (label === "Delete") {
        expect(fn).not.toHaveBeenCalled();
        confirmDialog(form === "all" ? "Delete all" : "Delete");
      }

      await waitFor(() => expect(fn).toHaveBeenCalledWith(...args));
      expect(fn).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(mocked.listQueues.mock.calls.length).toBeGreaterThan(listCalls)
      );
      expect(listFnOf[state].mock.calls.length).toBeGreaterThan(pageCalls);
      if (message !== null) {
        // Exact text: Testing Library collapses whitespace by default.
        const normalizer = getDefaultNormalizer({ collapseWhitespace: false });
        expect(
          await screen.findByText(message, { normalizer })
        ).toBeInTheDocument();
      }
    }
  );

  it("shows the server's error and keeps the list when an action fails", async () => {
    mocked.listPendingTasks.mockResolvedValue({
      tasks: [task("pending01"), task("pending02")],
      stats: queue(),
    });
    mocked.deletePendingTask.mockRejectedValue(
      axiosError(404, "task not found")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderQueuePage("/queues/default?status=pending");
    expect(await screen.findByText("pending01")).toBeInTheDocument();

    clickRowAction("pending01", "Delete");
    confirmDialog("Delete");

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete pending task: task not found"
    );
    expect(screen.getByText("pending01")).toBeInTheDocument();
    expect(screen.getByText("pending02")).toBeInTheDocument();
  });

  it("shows a row's running action in place of its buttons", async () => {
    let finish: () => void = () => {};
    mocked.runRetryTask.mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve))
    );
    await openTab("retry");
    const row = rowOf("retry01");

    clickRowAction("retry01", "Run");

    expect(
      await within(row).findByRole("progressbar", { name: "Action in progress" })
    ).toBeInTheDocument();
    // The running row offers no action to start alongside it.
    for (const label of ["Delete", "Archive", "Run"]) {
      expect(
        within(row).queryByRole("button", { name: `${label} retry01` })
      ).not.toBeInTheDocument();
    }
    expect(mocked.runRetryTask).toHaveBeenCalledTimes(1);
    // The other rows keep theirs.
    const other = rowOf("retry02");
    expect(within(other).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(rowAction("retry02", "Run")).toBeEnabled();

    finish();
    await waitFor(() =>
      expect(within(row).queryByRole("progressbar")).not.toBeInTheDocument()
    );
    expect(rowAction("retry01", "Delete")).toBeEnabled();
  });

  it("shows a running batch action on its button and its rows", async () => {
    let finish: (r: api.BatchArchiveTasksResponse) => void = () => {};
    mocked.batchArchiveScheduledTasks.mockReturnValue(
      new Promise((resolve) => (finish = resolve))
    );
    await openTab("scheduled");

    selectRow("scheduled01");
    fireEvent.click(batchAction("Archive"));

    const button = batchAction("Archive");
    await waitFor(() => expect(button).toBeDisabled());
    expect(within(button).getByRole("progressbar")).toBeInTheDocument();
    fireEvent.click(button);
    expect(mocked.batchArchiveScheduledTasks).toHaveBeenCalledTimes(1);
    expect(
      within(rowOf("scheduled01")).getByRole("progressbar", {
        name: "Action in progress",
      })
    ).toBeInTheDocument();
    expect(
      within(rowOf("scheduled02")).queryByRole("progressbar")
    ).not.toBeInTheDocument();
    expect(rowAction("scheduled02", "Run")).toBeEnabled();

    finish({ archived_ids: ["scheduled01"], error_ids: [] });
    expect(
      await screen.findByText("1 scheduled task is now archived")
    ).toBeInTheDocument();
    // A successful batch action clears the selection, which hides the bar.
    await waitFor(() =>
      expect(
        screen.queryByRole("toolbar", { name: "Selected tasks" })
      ).not.toBeInTheDocument()
    );
    expect(within(rowOf("scheduled01")).getByRole("checkbox")).not.toBeChecked();
  });

  it("shows a running all action on the actions button and every row", async () => {
    let finish: () => void = () => {};
    mocked.deleteAllCompletedTasks.mockReturnValue(
      new Promise((resolve) => (finish = () => resolve({ deleted: 2 })))
    );
    await openTab("completed");

    openAllMenu();
    fireEvent.click(allAction("Delete"));
    confirmDialog("Delete all");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    expect(
      await within(allMenuButton()).findByRole("progressbar")
    ).toBeInTheDocument();
    openAllMenu();
    const item = allAction("Delete");
    expect(item).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(item);
    expect(mocked.deleteAllCompletedTasks).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    for (const id of ["completed01", "completed02"]) {
      expect(
        within(rowOf(id)).getByRole("progressbar", { name: "Action in progress" })
      ).toBeInTheDocument();
    }

    finish();
    expect(
      await screen.findByText("All completed tasks deleted")
    ).toBeInTheDocument();
  });

  // v0.7.2 showed "Canceling" once the cancel signal was sent, until the next
  // poll; here it shows from the click until the list has refetched.
  it.each([
    ["single", ["active01"]],
    ["all", ["active01", "active02"]],
  ])("shows Canceling while a %s cancel runs", async (form, canceling) => {
    let finish: () => void = () => {};
    const pending = new Promise<void>((resolve) => (finish = resolve));
    mocked.cancelActiveTask.mockReturnValue(pending);
    mocked.cancelAllActiveTasks.mockReturnValue(pending);
    await openTab("active");
    const status = (id: string) => within(rowOf(id)).getAllByRole("cell")[3];
    expect(status("active01")).toHaveTextContent("Running");

    if (form === "single") {
      clickRowAction("active01", "Cancel");
    } else {
      openAllMenu();
      fireEvent.click(allAction("Cancel"));
    }

    await waitFor(() =>
      expect(status("active01")).toHaveTextContent("Canceling")
    );
    for (const id of ["active01", "active02"]) {
      expect(status(id)).toHaveTextContent(
        canceling.includes(id) ? "Canceling" : "Running"
      );
    }
    finish();
    await waitFor(() => expect(status("active01")).toHaveTextContent("Running"));
  });

  it("shows no action in read-only mode", async () => {
    window.READ_ONLY = true;
    try {
      await openTab("retry");
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Actions on all/ })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("columnheader", { name: "Actions" })
      ).not.toBeInTheDocument();
      // Type, Payload, Retry in, Last error, Retried (the ID is the row header).
      expect(within(rowOf("retry01")).getAllByRole("cell")).toHaveLength(5);
      for (const label of ["Delete", "Archive", "Run"]) {
        expect(
          screen.queryByRole("button", { name: `${label} retry01` })
        ).not.toBeInTheDocument();
      }
    } finally {
      window.READ_ONLY = false;
    }
  });

  it("counts the tasks a batch action reached, not the ones selected", async () => {
    mocked.batchRunRetryTasks.mockResolvedValue({
      pending_ids: ["retry01"],
      error_ids: ["retry02"],
    });
    await openTab("retry");

    selectRow("retry01");
    selectRow("retry02");
    fireEvent.click(batchAction("Run"));

    expect(
      await screen.findByText("1 retry task is now pending")
    ).toBeInTheDocument();
  });

  it("shows the error of a failed batch action and keeps the selection", async () => {
    mocked.batchDeleteArchivedTasks.mockRejectedValue(
      axiosError(500, "redis is down")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openTab("archived");

    selectRow("archived01");
    selectRow("archived02");
    fireEvent.click(batchAction("Delete"));
    confirmDialog("Delete");

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete 2 archived tasks: redis is down"
    );
    expect(batchAction("Delete")).toBeEnabled();
    expect(within(rowOf("archived01")).getByRole("checkbox")).toBeChecked();
  });

  it("shows the error of a failed all action", async () => {
    mocked.runAllAggregatingTasks.mockRejectedValue(
      axiosError(500, "redis is down")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openTab("aggregating");

    openAllMenu();
    fireEvent.click(allAction("Run"));

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not run all tasks in group g1: redis is down"
    );
  });
});

describe("delete confirmation", () => {
  it.each([
    ["single", "Delete task pending01?", "Delete"],
    ["batch", "Delete 2 selected tasks in default?", "Delete"],
    ["all", "Delete all 2 pending tasks in default?", "Delete all"],
  ] as const)(
    "asks before a %s delete, focusing Cancel, and Cancel deletes nothing",
    async (form, title, confirmLabel) => {
      await openTab("pending");

      if (form === "single") {
        clickRowAction("pending01", "Delete");
      } else if (form === "batch") {
        selectRow("pending01");
        selectRow("pending02");
        fireEvent.click(batchAction("Delete"));
      } else {
        openAllMenu();
        fireEvent.click(allAction("Delete"));
      }

      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveAccessibleName(title);
      expect(
        within(dialog).getByRole("button", { name: confirmLabel })
      ).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();

      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      );
      expect(mocked.deletePendingTask).not.toHaveBeenCalled();
      expect(mocked.batchDeletePendingTasks).not.toHaveBeenCalled();
      expect(mocked.deleteAllPendingTasks).not.toHaveBeenCalled();
      expect(screen.getByText("pending01")).toBeInTheDocument();
    }
  );

  it.each([
    [1, "Delete 1 selected task in default?", "The selected task is removed"],
    [2, "Delete 2 selected tasks in default?", "The 2 selected tasks are removed"],
  ])(
    "words a batch delete of %i task(s) to agree with the count",
    async (n, title, body) => {
      await openTab("pending");

      selectRow("pending01");
      if (n === 2) selectRow("pending02");
      fireEvent.click(batchAction("Delete"));

      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveAccessibleName(title);
      const description = document.getElementById(
        dialog.getAttribute("aria-describedby")!
      );
      expect(description).toHaveTextContent(
        `${body} from the queue. This can't be undone.`
      );
    }
  );

  it("names the group in the aggregating tab's Delete all", async () => {
    await openTab("aggregating");

    openAllMenu();
    fireEvent.click(allAction("Delete"));

    expect(await screen.findByRole("dialog")).toHaveAccessibleName(
      "Delete all 2 tasks in group g1?"
    );
  });

  it("runs the other actions without asking", async () => {
    mocked.archivePendingTask.mockResolvedValue();
    await openTab("pending");

    clickRowAction("pending01", "Archive");

    await waitFor(() =>
      expect(mocked.archivePendingTask).toHaveBeenCalledWith(
        "default",
        "pending01"
      )
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("task table", () => {
  it("shows every row's actions without hovering, named with the task ID", async () => {
    await openTab("retry");

    for (const id of ["retry01", "retry02"]) {
      for (const label of ["Run", "Archive", "Delete"]) {
        expect(rowAction(id, label)).toBeVisible();
      }
    }
  });

  it("labels the checkboxes and marks the selected rows", async () => {
    await openTab("pending");

    const all = screen.getByRole("checkbox", { name: "Select all on this page" });
    selectRow("pending01");
    expect(rowOf("pending01")).toHaveAttribute("aria-selected", "true");
    expect(rowOf("pending02")).toHaveAttribute("aria-selected", "false");
    expect(all).toHaveAttribute("data-indeterminate", "true");
    expect(
      within(screen.getByRole("toolbar", { name: "Selected tasks" })).getByText(
        "1"
      )
    ).toBeInTheDocument();

    fireEvent.click(all);
    expect(all).toBeChecked();
    expect(rowOf("pending02")).toHaveAttribute("aria-selected", "true");

    fireEvent.click(
      within(screen.getByRole("toolbar", { name: "Selected tasks" })).getByRole(
        "button",
        { name: "Clear" }
      )
    );
    expect(all).not.toBeChecked();
    expect(
      screen.queryByRole("toolbar", { name: "Selected tasks" })
    ).not.toBeInTheDocument();
  });

  it("shows retried / max under a Retried column of numbers", async () => {
    listFnOf.retry.mockResolvedValue({
      tasks: [task("retry01", { state: "retry", retried: 1, max_retry: 3 })],
      stats: queue(),
    });
    renderQueuePage("/queues/default?status=retry");

    expect(await screen.findByText("retry01")).toBeInTheDocument();
    const header = screen.getByRole("columnheader", { name: "Retried" });
    expect(header).toHaveStyle({ textAlign: "right" });
    expect(within(rowOf("retry01")).getAllByRole("cell").at(-2)).toHaveTextContent(
      "1 / 3"
    );
  });

  it("shows a payload and an error on one line, all of them in a tooltip", async () => {
    listFnOf.retry.mockResolvedValue({
      tasks: [
        task("retry01", {
          state: "retry",
          payload: '{"a":1}',
          error_message: "first line\nsecond line",
        }),
      ],
      stats: queue(),
    });
    renderQueuePage("/queues/default?status=retry");

    const errorLine = await screen.findByText("first line");
    expect(screen.queryByText(/second line/)).not.toBeInTheDocument();
    fireEvent.mouseOver(errorLine);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "first line second line"
    );
  });

  it("opens a task from its ID", async () => {
    await openTab("pending");

    expect(screen.getByRole("link", { name: "pending01" })).toHaveAttribute(
      "href",
      "/queues/default/tasks/pending01"
    );
  });

  it("goes to the task ID typed in the search box", async () => {
    await openTab("retry");

    const box = screen.getByRole("textbox", { name: "Go to task ID" });
    fireEvent.change(box, { target: { value: " retry02 " } });
    fireEvent.keyDown(box, { key: "Enter" });

    expect(await screen.findByText("task page retry02")).toBeInTheDocument();
  });

  it("says when a tab has no tasks", async () => {
    mocked.listArchivedTasks.mockResolvedValue({ tasks: [], stats: queue() });
    renderQueuePage("/queues/default?status=archived");

    expect(await screen.findByText("No archived tasks")).toBeInTheDocument();
    expect(screen.getByText(/has nothing in this state right now/)).toBeInTheDocument();
  });

  it("says when the queue has no aggregation groups", async () => {
    mocked.listGroups.mockResolvedValue({ stats: queue(), groups: [] });
    renderQueuePage("/queues/default?status=aggregating");

    expect(await screen.findByText("No aggregating tasks")).toBeInTheDocument();
  });

  it("counts no tasks in the ⋯ menu once the selected group is gone", async () => {
    // g1 has 2 tasks until it is emptied elsewhere; from then on the groups
    // list (which only has groups with tasks) leaves it out.
    let g1Emptied = false;
    mocked.listGroups.mockImplementation(async () => ({
      stats: queue(),
      groups: [
        ...(g1Emptied ? [] : [{ group: "g1", size: 2 }]),
        { group: "g2", size: 1 },
      ],
    }));
    mocked.listAggregatingTasks.mockImplementation(async () => ({
      tasks: g1Emptied
        ? []
        : [
            task("agg01", { state: "aggregating", group: "g1" }),
            task("agg02", { state: "aggregating", group: "g1" }),
          ],
      stats: queue(),
      groups: [],
    }));
    // A 50 ms poll interval.
    renderQueuePage("/queues/default?status=aggregating", 0.05);
    await selectGroup("g1");
    expect(await screen.findByText("agg01")).toBeInTheDocument();

    g1Emptied = true;
    expect(
      await screen.findByText("Its tasks have been run, archived or deleted.")
    ).toBeInTheDocument();
    openAllMenu();
    for (const label of ["Run", "Archive", "Delete"]) {
      const item = screen.getByRole("menuitem", {
        name: new RegExp(`^${label} all`),
      });
      expect(item).toHaveTextContent(`${label} all 0`);
      expect(item).toHaveAttribute("aria-disabled", "true");
    }
  });

  it("keeps the rows when a poll fails, with a line saying so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocked.listPendingTasks
      .mockResolvedValueOnce({ tasks: [task("pending01")], stats: queue() })
      .mockRejectedValue(axiosError(500, "redis is down"));
    // A 50 ms poll interval.
    renderQueuePage("/queues/default?status=pending", 0.05);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not refresh: redis is down"
    );
    expect(screen.getByText("pending01")).toBeInTheDocument();
  });

  it("shows the load error when there is no data yet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocked.listPendingTasks.mockRejectedValue(axiosError(500, "redis is down"));
    renderQueuePage("/queues/default?status=pending");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load tasks: redis is down"
    );
  });
});

describe("pagination", () => {
  it("pages through the list and labels its buttons", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue({ pending: 45 })] });
    mocked.listPendingTasks.mockResolvedValue({
      tasks: [task("pending01")],
      stats: queue(),
    });
    renderQueuePage("/queues/default?status=pending");
    const nav = await screen.findByRole("navigation", { name: "Pagination" });
    await waitFor(() => expect(nav).toHaveTextContent("1–20 of 45"));
    expect(within(nav).getByRole("button", { name: "First page" })).toBeDisabled();
    expect(
      within(nav).getByRole("button", { name: "Previous page" })
    ).toBeDisabled();

    fireEvent.click(within(nav).getByRole("button", { name: "Last page" }));

    await waitFor(() =>
      expect(mocked.listPendingTasks).toHaveBeenCalledWith("default", {
        page: 3,
        size: 20,
      })
    );
    expect(nav).toHaveTextContent("41–45 of 45");
    expect(within(nav).getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("saves the rows per page to the settings", async () => {
    mocked.listQueues.mockResolvedValue({ queues: [queue({ pending: 45 })] });
    mocked.listPendingTasks.mockResolvedValue({
      tasks: [task("pending01")],
      stats: queue(),
    });
    renderQueuePage("/queues/default?status=pending");

    fireEvent.mouseDown(
      await screen.findByRole("combobox", { name: /^Rows per page/ })
    );
    fireEvent.click(await screen.findByRole("option", { name: "60" }));

    await waitFor(() =>
      expect(mocked.listPendingTasks).toHaveBeenCalledWith("default", {
        page: 1,
        size: 60,
      })
    );
    expect(
      JSON.parse(localStorage.getItem("asynqmon:state")!).settings
        .taskRowsPerPage
    ).toBe(60);
  });
});
