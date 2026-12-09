import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
import * as api from "../api";
import { TaskInfo } from "../api";
import { createAppTheme } from "../theme";
import { tokens } from "../theme/tokens";
import { paths, taskDetailsPath } from "../paths";
import { queryClient } from "../queryClient";
import { SettingsProvider } from "../settings";
import { NotificationsProvider } from "../notifications";
import TaskDetailsView from "./TaskDetailsView";

vi.mock("../api");

const mocked = vi.mocked(api);

// setPollInterval saves the Settings poll interval (key and format in
// settings.tsx), read by the next render. beforeEach sets a minute, which
// keeps timers out of most tests: a later poll is simulated by refetching
// through the client. A test that needs real polling lowers it.
function setPollInterval(seconds: number) {
  localStorage.setItem(
    "asynqmon:state",
    JSON.stringify({ settings: { pollInterval: seconds } })
  );
}

function task(overrides: Partial<TaskInfo>): TaskInfo {
  return {
    id: "pending01",
    queue: "default",
    type: "email:send",
    payload: '{"to":"a@example.com","n":1}',
    state: "pending",
    start_time: "",
    max_retry: 25,
    retried: 0,
    last_failed_at: "",
    error_message: "",
    next_process_at: "2026-12-08T10:00:00Z",
    timeout_seconds: 1800,
    deadline: "",
    group: "",
    completed_at: "",
    result: "",
    ttl_seconds: 0,
    is_orphaned: false,
    ...overrides,
  };
}

function httpError(status: number, data: string): AxiosError<string> {
  const headers = new AxiosHeaders();
  return new AxiosError<string>(
    `Request failed with status code ${status}`,
    "ERR_BAD_REQUEST",
    undefined,
    undefined,
    { status, statusText: "", data, headers, config: { headers } }
  );
}

// Where the router is, for the tests that follow a link or a navigation.
function Location() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

function renderView(qname: string, taskId: string) {
  // The app's shared client, because the task actions call invalidateQueue
  // on it; it is emptied before every test.
  render(
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          <NotificationsProvider>
            <MemoryRouter initialEntries={[taskDetailsPath(qname, taskId)]}>
              <Routes>
                <Route path={paths.TASK_DETAILS} element={<TaskDetailsView />} />
                <Route path="*" element={<Location />} />
              </Routes>
            </MemoryRouter>
          </NotificationsProvider>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
  return queryClient;
}

// The value of the key/value row named label ("ID", "Timeout").
function fact(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: "dt" });
  return term.nextElementSibling as HTMLElement;
}

// The task's h1, once the task has loaded (the h1 itself shows the ID from
// the URL at once).
async function heading(taskId: string) {
  await screen.findByText("Identity");
  return screen.getByRole("heading", { level: 1, name: taskId });
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  queryClient.clear();
  setPollInterval(60);
  window.READ_ONLY = false;
  mocked.listQueues.mockResolvedValue({ queues: [] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TaskDetailsView", () => {
  it("heads the page with the task's ID, state and type", async () => {
    mocked.getTaskInfo.mockResolvedValue(task({}));
    renderView("default", "pending01");

    const h1 = await heading("pending01");
    expect(mocked.getTaskInfo).toHaveBeenCalledWith("default", "pending01");
    const header = h1.parentElement!;
    expect(within(header).getByText("Pending")).toBeInTheDocument();
    expect(within(header).getByText("email:send")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "default · Pending" })
    ).toHaveAttribute("href", "/queues/default?status=pending");
  });

  it("lists the task's identity", async () => {
    mocked.getTaskInfo.mockResolvedValue(
      task({ id: "aggregating01", state: "aggregating", group: "shop-a" })
    );
    renderView("default", "aggregating01");
    await heading("aggregating01");

    expect(fact("ID")).toHaveTextContent("aggregating01");
    expect(fact("Type")).toHaveTextContent("email:send");
    expect(within(fact("Queue")).getByRole("link")).toHaveAttribute(
      "href",
      "/queues/default"
    );
    expect(fact("Group")).toHaveTextContent("shop-a");
  });

  it("times a retry task's next attempt, its timeout and deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T10:00:00Z"));
    mocked.getTaskInfo.mockResolvedValue(
      task({
        id: "retry01",
        state: "retry",
        next_process_at: "2026-12-08T11:55:30Z",
        timeout_seconds: 1800,
        deadline: "",
      })
    );
    renderView("default", "retry01");
    await heading("retry01");

    const next = fact("Next process at");
    expect(next.querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-12-08T11:55:30Z"
    );
    expect(next).toHaveTextContent("in 1h55m30s");
    expect(fact("Timeout")).toHaveTextContent("30m0s");
    expect(fact("Deadline")).toHaveTextContent("—");
    expect(screen.queryByText("Completed at", { selector: "dt" })).toBeNull();
    expect(screen.queryByText("TTL", { selector: "dt" })).toBeNull();
  });

  it("times a completed task's completion and how long it is kept", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T10:05:00Z"));
    mocked.getTaskInfo.mockResolvedValue(
      task({
        id: "completed03",
        state: "completed",
        next_process_at: "",
        completed_at: "2026-12-08T10:00:00Z",
        result: '{"ok":true}',
        ttl_seconds: 3725,
        timeout_seconds: 0,
      })
    );
    renderView("default", "completed03");
    await heading("completed03");

    expect(fact("Completed at")).toHaveTextContent("5m0s ago");
    expect(fact("TTL")).toHaveTextContent("1h2m5s left");
    expect(fact("Timeout")).toHaveTextContent("—");
    expect(screen.queryByText("Next process at", { selector: "dt" })).toBeNull();
  });

  it("says a completed task's retention has expired", async () => {
    mocked.getTaskInfo.mockResolvedValue(
      task({ id: "completed04", state: "completed", ttl_seconds: 0 })
    );
    renderView("default", "completed04");
    await heading("completed04");

    expect(fact("TTL")).toHaveTextContent("expired");
  });

  it("shows the last error in full above the facts, and retries", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T10:00:00Z"));
    const message =
      "webhook failed: 503 Service Unavailable\n    at deliver (webhook.go:88)";
    mocked.getTaskInfo.mockResolvedValue(
      task({
        id: "retry01",
        state: "retry",
        retried: 1,
        max_retry: 3,
        error_message: message,
        last_failed_at: "2026-12-08T08:54:11Z",
      })
    );
    renderView("default", "retry01");
    await heading("retry01");

    const block = screen.getByRole("region", { name: "Last error" });
    // Every line, as the server sent it.
    expect(block.querySelector("pre")!.textContent).toBe(message);
    expect(block).toHaveTextContent("1h5m49s ago");
    expect(fact("Retried")).toHaveTextContent("1 / 3");
    expect(fact("Last failed at")).toHaveTextContent("1h5m49s ago");
  });

  it("has no last error block for a task that never failed", async () => {
    mocked.getTaskInfo.mockResolvedValue(task({}));
    renderView("default", "pending01");
    await heading("pending01");

    expect(screen.queryByRole("region", { name: "Last error" })).toBeNull();
    expect(fact("Retried")).toHaveTextContent("0 / 25");
    expect(fact("Last failed at")).toHaveTextContent("—");
  });

  it("shows the payload pretty-printed, with its size and format", async () => {
    mocked.getTaskInfo.mockResolvedValue(task({}));
    renderView("default", "pending01");
    await heading("pending01");

    const payload = screen.getByRole("region", { name: "Payload" });
    expect(payload).toHaveTextContent("28 B · json");
    // Line wrapping ends the code with a newline of its own.
    expect(payload.querySelector("code")!.textContent!.trimEnd()).toBe(
      '{\n  "to": "a@example.com",\n  "n": 1\n}'
    );
    // Only a completed task has a result.
    expect(screen.queryByRole("region", { name: "Result" })).toBeNull();
  });

  it("highlights JSON in neutral colours, never a state's", async () => {
    mocked.getTaskInfo.mockResolvedValue(task({}));
    renderView("default", "pending01");
    await heading("pending01");

    const code = screen
      .getByRole("region", { name: "Payload" })
      .querySelector("code")!;
    const colorOf = (text: string) =>
      Array.from(code.querySelectorAll("span")).find(
        (span) => span.textContent === text
      )!.style.color;
    // jsdom writes inline colours as rgb().
    const rgb = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return `rgb(${r}, ${g}, ${b})`;
    };
    const light = tokens.modes.light;
    expect(colorOf('"to"')).toBe(rgb(light.text));
    expect(colorOf('"a@example.com"')).toBe(rgb(light.accentText));
    expect(colorOf("1")).toBe(rgb(light.textMuted));
  });

  it("counts the size in bytes, and shows text as is", async () => {
    mocked.getTaskInfo.mockResolvedValue(
      task({
        id: "completed04",
        state: "completed",
        payload: '{"name":"Hà"}',
        result: "done",
      })
    );
    renderView("default", "completed04");
    await heading("completed04");

    expect(screen.getByRole("region", { name: "Payload" })).toHaveTextContent(
      "14 B · json"
    );
    const result = screen.getByRole("region", { name: "Result" });
    expect(result).toHaveTextContent("4 B · text");
    expect(result.querySelector("code")!.textContent!.trimEnd()).toBe("done");
  });

  it("says a payload is binary rather than print it", async () => {
    mocked.getTaskInfo.mockResolvedValue(
      task({ payload: "non-printable bytes" })
    );
    renderView("default", "pending01");
    await heading("pending01");

    const payload = screen.getByRole("region", { name: "Payload" });
    expect(payload).toHaveTextContent("Binary data: not printable as text.");
    expect(payload).not.toHaveTextContent("non-printable bytes");
    expect(within(payload).queryByRole("button")).toBeNull();
  });

  describe("copy", () => {
    const writeText = vi.fn<(text: string) => Promise<void>>();
    beforeEach(() => {
      writeText.mockReset().mockResolvedValue();
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(navigator, "clipboard");
    });

    it("copies the task ID, the error and the payload as shown", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "retry01", state: "retry", error_message: "boom" })
      );
      renderView("default", "retry01");
      await heading("retry01");

      fireEvent.click(screen.getByRole("button", { name: "Copy task ID" }));
      expect(writeText).toHaveBeenLastCalledWith("retry01");
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Task ID copied"
      );

      fireEvent.click(screen.getByRole("button", { name: "Copy error" }));
      expect(writeText).toHaveBeenLastCalledWith("boom");

      fireEvent.click(screen.getByRole("button", { name: "Copy payload" }));
      expect(writeText).toHaveBeenLastCalledWith(
        '{\n  "to": "a@example.com",\n  "n": 1\n}'
      );
    });

    it("copies a completed task's result", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "completed03", state: "completed", result: "done" })
      );
      renderView("default", "completed03");
      await heading("completed03");

      fireEvent.click(screen.getByRole("button", { name: "Copy result" }));
      expect(writeText).toHaveBeenLastCalledWith("done");
    });

    it("says so when the clipboard refuses", async () => {
      writeText.mockRejectedValue(new Error("Write permission denied."));
      mocked.getTaskInfo.mockResolvedValue(task({}));
      renderView("default", "pending01");
      await heading("pending01");

      fireEvent.click(screen.getByRole("button", { name: "Copy task ID" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Could not copy task ID: Write permission denied."
      );
    });
  });

  it("says the task is gone when a later poll gets 404", async () => {
    mocked.getTaskInfo.mockResolvedValueOnce(
      task({ id: "active01", state: "active" })
    );
    const client = renderView("default", "active01");
    await heading("active01");

    mocked.getTaskInfo.mockRejectedValue(httpError(404, "task not found"));
    await client.refetchQueries();

    expect(
      await screen.findByRole("heading", { name: "Task not found" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no longer exists in/).textContent
    ).toBe(
      "active01 no longer exists in default. " +
        "It may have been processed, expired or deleted."
    );
    // The stale task is gone; the ways back stay.
    expect(screen.queryByText("Identity")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to default" })).toHaveAttribute(
      "href",
      "/queues/default"
    );
    expect(screen.getByRole("link", { name: "All queues" })).toHaveAttribute(
      "href",
      "/"
    );
  });

  it("stops polling once the task is gone", async () => {
    setPollInterval(0.02);
    mocked.getTaskInfo.mockRejectedValue(httpError(404, "task not found"));
    renderView("default", "active01");
    await screen.findByRole("heading", { name: "Task not found" });
    const calls = mocked.getTaskInfo.mock.calls.length;

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(mocked.getTaskInfo.mock.calls.length).toBe(calls);
  });

  it("shows any other error, and keeps polling", async () => {
    setPollInterval(0.02);
    mocked.getTaskInfo.mockRejectedValue(
      httpError(500, "redis: connection refused")
    );
    renderView("default", "pending01");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the task: redis: connection refused"
    );
    const calls = mocked.getTaskInfo.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(mocked.getTaskInfo.mock.calls.length).toBeGreaterThan(calls);
  });

  it("keeps the task on screen when a later poll fails", async () => {
    mocked.getTaskInfo.mockResolvedValueOnce(task({}));
    const client = renderView("default", "pending01");
    await heading("pending01");

    mocked.getTaskInfo.mockRejectedValue(
      httpError(500, "redis: connection refused")
    );
    await client.refetchQueries();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not refresh: redis: connection refused"
    );
    expect(fact("ID")).toHaveTextContent("pending01");
  });

  describe("actions", () => {
    // The action buttons of the header, by name, in order.
    function actionNames(): string[] {
      const header = screen.getByRole("heading", { level: 1 }).parentElement!;
      return within(header)
        .getAllByRole("button")
        .map((b) => b.textContent!)
        .filter((name) => name !== "");
    }

    it.each([
      ["active", ["Cancel"]],
      ["pending", ["Archive", "Delete"]],
      ["aggregating", ["Run", "Archive", "Delete"]],
      ["scheduled", ["Run", "Archive", "Delete"]],
      ["retry", ["Run", "Archive", "Delete"]],
      ["archived", ["Run", "Delete"]],
      ["completed", ["Delete"]],
    ])("offers the actions of a %s task", async (state, names) => {
      mocked.getTaskInfo.mockResolvedValue(task({ id: "t01", state }));
      renderView("default", "t01");
      await heading("t01");

      expect(actionNames()).toEqual(names);
    });

    it("runs the task and shows its new state", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "retry01", state: "retry" })
      );
      mocked.runRetryTask.mockImplementation(async () => {
        mocked.getTaskInfo.mockResolvedValue(
          task({ id: "retry01", state: "pending" })
        );
      });
      renderView("default", "retry01");
      await heading("retry01");

      fireEvent.click(screen.getByRole("button", { name: "Run" }));

      expect(await screen.findByRole("status")).toHaveTextContent(
        "Retry task is now pending"
      );
      expect(mocked.runRetryTask).toHaveBeenCalledWith("default", "retry01");
      await waitFor(() => expect(actionNames()).toEqual(["Archive", "Delete"]));
      expect(
        screen.getByRole("link", { name: "default · Pending" })
      ).toBeInTheDocument();
    });

    it("acts on an aggregating task within its group", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "aggregating01", state: "aggregating", group: "shop-a" })
      );
      mocked.archiveAggregatingTask.mockResolvedValue(undefined);
      renderView("default", "aggregating01");
      await heading("aggregating01");

      fireEvent.click(screen.getByRole("button", { name: "Archive" }));

      await waitFor(() =>
        expect(mocked.archiveAggregatingTask).toHaveBeenCalledWith(
          "default",
          "shop-a",
          "aggregating01"
        )
      );
    });

    it("deletes only once confirmed, then returns to the queue", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "retry01", state: "retry" })
      );
      mocked.deleteRetryTask.mockImplementation(async () => {
        mocked.getTaskInfo.mockRejectedValue(httpError(404, "task not found"));
      });
      renderView("default", "retry01");
      await heading("retry01");

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      let dialog = screen.getByRole("dialog", { name: "Delete task retry01?" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(mocked.deleteRetryTask).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      dialog = screen.getByRole("dialog", { name: "Delete task retry01?" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

      expect(await screen.findByTestId("location")).toHaveTextContent(
        "/queues/default?status=retry"
      );
      expect(mocked.deleteRetryTask).toHaveBeenCalledWith("default", "retry01");
      expect(screen.getByRole("status")).toHaveTextContent("Retry task deleted");
    });

    it("cancels an active task without asking", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "active01", state: "active" })
      );
      mocked.cancelActiveTask.mockResolvedValue(undefined);
      renderView("default", "active01");
      await heading("active01");

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      // Only deletes confirm, as on the queue page.
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Cancelation signal sent to task active01"
      );
      expect(mocked.cancelActiveTask).toHaveBeenCalledWith("default", "active01");
    });

    it("says why an action failed", async () => {
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "retry01", state: "retry" })
      );
      mocked.runRetryTask.mockRejectedValue(httpError(500, "redis is down"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      renderView("default", "retry01");
      await heading("retry01");

      fireEvent.click(screen.getByRole("button", { name: "Run" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Could not run retry task: redis is down"
      );
    });

    it("offers no action in read-only mode", async () => {
      window.READ_ONLY = true;
      mocked.getTaskInfo.mockResolvedValue(
        task({ id: "retry01", state: "retry" })
      );
      renderView("default", "retry01");
      await heading("retry01");

      expect(actionNames()).toEqual([]);
      // Copying changes nothing, so it stays.
      expect(
        screen.getByRole("button", { name: "Copy task ID" })
      ).toBeInTheDocument();
    });
  });

  it("shows no next process time for an active task", async () => {
    mocked.getTaskInfo.mockResolvedValue(
      task({ id: "active01", state: "active", next_process_at: "" })
    );
    renderView("default", "active01");
    await heading("active01");

    expect(screen.queryByText("Next process at", { selector: "dt" })).toBeNull();
    expect(fact("Timeout")).toHaveTextContent("30m0s");
  });
});
