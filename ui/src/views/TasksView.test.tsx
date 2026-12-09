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
import { MemoryRouter, Route, Routes } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import * as api from "../api";
import { Queue, TaskInfo } from "../api";
import { createAppTheme } from "../theme";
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
              </Routes>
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
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();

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
      screen.queryByRole("button", { name: "Delete" })
    ).not.toBeInTheDocument();

    groupb.resolve({
      tasks: [task("taskb", { state: "aggregating", group: "groupb" })],
      stats: queue(),
      groups: [],
    });
    expect(await screen.findByText("taskb")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete" })
    ).not.toBeInTheDocument();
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

// clickRowAction hovers the row's action cell, which shows its buttons, and
// clicks the one named name.
function clickRowAction(taskId: string, name: string) {
  const row = screen.getByText(taskId).closest("tr")!;
  fireEvent.mouseEnter(within(row).getAllByRole("cell").at(-1)!);
  fireEvent.click(within(row).getByRole("button", { name }));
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
  const row = screen.getByText(taskId).closest("tr")!;
  fireEvent.click(within(row).getByRole("checkbox"));
}

function openAllMenu() {
  fireEvent.click(screen.getByRole("button", { name: "actions" }));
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
    [state, "all", `${label} All`, fns[2], qargs, {}, messages[2]]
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
        fireEvent.click(screen.getByRole("button", { name: label }));
      } else {
        openAllMenu();
        fireEvent.click(screen.getByRole("menuitem", { name: label }));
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

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete pending task: task not found"
    );
    expect(screen.getByText("pending01")).toBeInTheDocument();
    expect(screen.getByText("pending02")).toBeInTheDocument();
  });

  it("shows a row's running action in place of its buttons", async () => {
    let finish: () => void = () => {};
    mocked.deleteRetryTask.mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve))
    );
    await openTab("retry");
    const row = screen.getByText("retry01").closest("tr")!;

    clickRowAction("retry01", "Delete");

    expect(
      await within(row).findByRole("progressbar", { name: "Action in progress" })
    ).toBeInTheDocument();
    // Hovering the running row offers no action to start alongside it.
    fireEvent.mouseEnter(within(row).getAllByRole("cell").at(-1)!);
    for (const name of ["Delete", "Archive", "Run"]) {
      expect(within(row).queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(mocked.deleteRetryTask).toHaveBeenCalledTimes(1);
    // The other rows keep theirs.
    const other = screen.getByText("retry02").closest("tr")!;
    expect(within(other).queryByRole("progressbar")).not.toBeInTheDocument();
    fireEvent.mouseEnter(within(other).getAllByRole("cell").at(-1)!);
    expect(within(other).getByRole("button", { name: "Run" })).toBeEnabled();

    finish();
    await waitFor(() =>
      expect(within(row).queryByRole("progressbar")).not.toBeInTheDocument()
    );
    fireEvent.mouseEnter(within(row).getAllByRole("cell").at(-1)!);
    expect(within(row).getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("shows a running batch action on its button and its rows", async () => {
    let finish: (r: api.BatchArchiveTasksResponse) => void = () => {};
    mocked.batchArchiveScheduledTasks.mockReturnValue(
      new Promise((resolve) => (finish = resolve))
    );
    await openTab("scheduled");

    selectRow("scheduled01");
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));

    const button = screen.getByRole("button", { name: "Archive" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(within(button).getByRole("progressbar")).toBeInTheDocument();
    fireEvent.click(button);
    expect(mocked.batchArchiveScheduledTasks).toHaveBeenCalledTimes(1);
    const row = screen.getByText("scheduled01").closest("tr")!;
    expect(
      within(row).getByRole("progressbar", { name: "Action in progress" })
    ).toBeInTheDocument();
    const other = screen.getByText("scheduled02").closest("tr")!;
    expect(within(other).queryByRole("progressbar")).not.toBeInTheDocument();
    fireEvent.mouseEnter(within(other).getAllByRole("cell").at(-1)!);
    expect(within(other).getByRole("button", { name: "Run" })).toBeEnabled();

    finish({ archived_ids: ["scheduled01"], error_ids: [] });
    expect(
      await screen.findByText("1 scheduled task is now archived")
    ).toBeInTheDocument();
    // A successful batch action clears the selection, which hides the toolbar.
    await waitFor(() =>
      expect(within(row).getByRole("checkbox")).not.toBeChecked()
    );
  });

  it("shows a running all action on the actions button and every row", async () => {
    let finish: () => void = () => {};
    mocked.deleteAllCompletedTasks.mockReturnValue(
      new Promise((resolve) => (finish = () => resolve({ deleted: 2 })))
    );
    await openTab("completed");

    openAllMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete All" }));

    const actions = screen.getByRole("button", { name: "actions" });
    expect(await within(actions).findByRole("progressbar")).toBeInTheDocument();
    openAllMenu();
    const item = screen.getByRole("menuitem", { name: "Delete All" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(item);
    expect(mocked.deleteAllCompletedTasks).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    for (const id of ["completed01", "completed02"]) {
      const row = screen.getByText(id).closest("tr")!;
      expect(
        within(row).getByRole("progressbar", { name: "Action in progress" })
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
    ["Cancel", ["active01"]],
    ["Cancel All", ["active01", "active02"]],
  ])("shows Canceling while %s runs", async (label, canceling) => {
    let finish: () => void = () => {};
    const pending = new Promise<void>((resolve) => (finish = resolve));
    mocked.cancelActiveTask.mockReturnValue(pending);
    mocked.cancelAllActiveTasks.mockReturnValue(pending);
    await openTab("active");
    const status = (id: string) =>
      within(screen.getByText(id).closest("tr")!).getAllByRole("cell")[3];
    expect(status("active01")).toHaveTextContent("Running");

    if (label === "Cancel") {
      clickRowAction("active01", label);
    } else {
      openAllMenu();
      fireEvent.click(screen.getByRole("menuitem", { name: label }));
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
        screen.queryByRole("button", { name: "actions" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("columnheader", { name: "Actions" })
      ).not.toBeInTheDocument();
      const row = screen.getByText("retry01").closest("tr")!;
      expect(within(row).getAllByRole("cell")).toHaveLength(6);
      for (const name of ["Delete", "Archive", "Run"]) {
        expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: "Run" }));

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
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete 2 archived tasks: redis is down"
    );
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    const row = screen.getByText("archived01").closest("tr")!;
    expect(within(row).getByRole("checkbox")).toBeChecked();
  });

  it("shows the error of a failed all action", async () => {
    mocked.runAllAggregatingTasks.mockRejectedValue(
      axiosError(500, "redis is down")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openTab("aggregating");

    openAllMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Run All" }));

    // A failure stays on screen as an alert until dismissed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not run all tasks in group g1: redis is down"
    );
  });
});
