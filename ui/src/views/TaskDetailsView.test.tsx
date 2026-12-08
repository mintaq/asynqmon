import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter, Route, Routes } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
import * as api from "../api";
import { Queue, TaskInfo } from "../api";
import { createAppTheme } from "../theme";
import { paths, taskDetailsPath } from "../paths";
import { SettingsProvider } from "../settings";
import TaskDetailsView from "./TaskDetailsView";

vi.mock("../api");

const getTaskInfoMock = vi.mocked(api.getTaskInfo);
const listQueuesMock = vi.mocked(api.listQueues);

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

function renderView(qname: string, taskId: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          <MemoryRouter initialEntries={[taskDetailsPath(qname, taskId)]}>
            <Routes>
              <Route path={paths.TASK_DETAILS} element={<TaskDetailsView />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
  return client;
}

// The value printed in the info row whose label is `label` ("ID:", "Type:").
function infoValue(label: string): string {
  const key = screen.getByText(label, { exact: false, selector: "h6" });
  return key.parentElement!.textContent!.slice(key.textContent!.length).trim();
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  setPollInterval(60);
  listQueuesMock.mockResolvedValue({ queues: [] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TaskDetailsView", () => {
  it("shows every field of a pending task", async () => {
    getTaskInfoMock.mockResolvedValue(task({}));
    renderView("default", "pending01");

    expect(await screen.findByText("pending01")).toBeInTheDocument();
    expect(getTaskInfoMock).toHaveBeenCalledWith("default", "pending01");
    expect(infoValue("ID:")).toBe("pending01");
    expect(infoValue("Type:")).toBe("email:send");
    expect(infoValue("State:")).toBe("pending");
    expect(infoValue("Queue:")).toBe("default");
    expect(infoValue("Retry:")).toBe("0/25");
    expect(infoValue("Last Failure:")).toBe("-");
    expect(infoValue("Next Process Time:")).toBe("2026-12-08T10:00:00Z");
    expect(infoValue("Timeout:")).toBe("1800 seconds");
    expect(infoValue("Deadline:")).toBe("-");
    // Payload is pretty-printed JSON, two-space indent.
    expect(infoValue("Payload:")).toBe(
      '{\n  "to": "a@example.com",\n  "n": 1\n}'
    );
    expect(screen.queryByText("Completed:", { exact: false })).toBeNull();
  });

  it("shows the last failure of a retry task", async () => {
    getTaskInfoMock.mockResolvedValue(
      task({
        id: "retry01",
        state: "retry",
        retried: 3,
        max_retry: 5,
        error_message: "smtp timeout",
        last_failed_at: "2026-12-08T09:00:00Z",
        deadline: "2026-12-08T11:00:00Z",
        timeout_seconds: 0,
      })
    );
    renderView("default", "retry01");

    expect(await screen.findByText("retry01")).toBeInTheDocument();
    expect(infoValue("State:")).toBe("retry");
    expect(infoValue("Retry:")).toBe("3/5");
    expect(infoValue("Last Failure:")).toBe(
      "smtp timeout (2026-12-08T09:00:00Z)"
    );
    expect(infoValue("Timeout:")).toBe("-");
    expect(infoValue("Deadline:")).toBe("2026-12-08T11:00:00Z");
    expect(screen.queryByText("Result:", { exact: false })).toBeNull();
  });

  it("shows completion time, pretty-printed result and TTL of a completed task", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T10:05:00Z"));
    getTaskInfoMock.mockResolvedValue(
      task({
        id: "completed03",
        state: "completed",
        completed_at: "2026-12-08T10:00:00Z",
        result: '{"ok":true}',
        ttl_seconds: 3725,
      })
    );
    renderView("default", "completed03");

    expect(await screen.findByText("completed03")).toBeInTheDocument();
    expect(infoValue("Completed:")).toBe(
      "5m0s ago (2026-12-08T10:00:00Z)"
    );
    expect(infoValue("Result:")).toBe('{\n  "ok": true\n}');
    expect(infoValue("TTL:")).toBe("1h2m5s left");
  });

  it("shows a non-JSON payload as is, and an expired TTL", async () => {
    getTaskInfoMock.mockResolvedValue(
      task({
        id: "completed04",
        state: "completed",
        payload: "plain text",
        completed_at: "2026-12-08T10:00:00Z",
        result: "done",
        ttl_seconds: 0,
      })
    );
    renderView("default", "completed04");

    expect(await screen.findByText("completed04")).toBeInTheDocument();
    expect(infoValue("Payload:")).toBe("plain text");
    expect(infoValue("Result:")).toBe("done");
    expect(infoValue("TTL:")).toBe("expired");
  });

  it("lists every queue in the breadcrumb menu", async () => {
    getTaskInfoMock.mockResolvedValue(task({}));
    // The menu reads only the name of each queue.
    listQueuesMock.mockResolvedValue({
      queues: ["low", "default", "critical"].map((q) => ({ queue: q }) as Queue),
    });
    renderView("default", "pending01");
    await screen.findByText("pending01");

    fireEvent.click(screen.getByText("default", { selector: "span" }));

    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "critical",
      "default",
      "low",
    ]);
  });

  it("says the task is gone when a later poll gets 404", async () => {
    getTaskInfoMock.mockResolvedValueOnce(task({ id: "active01" }));
    const client = renderView("default", "active01");
    expect(await screen.findByText("active01")).toBeInTheDocument();

    getTaskInfoMock.mockRejectedValue(httpError(404, "task not found"));
    await client.refetchQueries();

    expect(await screen.findByText("Task not found")).toBeInTheDocument();
    expect(
      screen.getByText(
        'Task active01 no longer exists in queue "default". It may have been processed, expired or deleted.'
      )
    ).toBeInTheDocument();
    // The stale task info is gone; the way back stays.
    expect(screen.queryByText("Task Info")).toBeNull();
    expect(screen.getByRole("button", { name: "Go Back" })).toBeInTheDocument();
  });

  it("stops polling once the task is gone", async () => {
    setPollInterval(0.02);
    getTaskInfoMock.mockRejectedValue(httpError(404, "task not found"));
    renderView("default", "active01");
    expect(await screen.findByText("Task not found")).toBeInTheDocument();
    const calls = getTaskInfoMock.mock.calls.length;

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(getTaskInfoMock.mock.calls.length).toBe(calls);
  });

  it("shows any other error as before, and keeps polling", async () => {
    setPollInterval(0.02);
    getTaskInfoMock.mockRejectedValue(httpError(500, "redis: connection refused"));
    renderView("default", "pending01");

    expect(await screen.findByText("Error")).toBeInTheDocument();
    expect(screen.getByText("redis: connection refused")).toBeInTheDocument();
    const calls = getTaskInfoMock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(getTaskInfoMock.mock.calls.length).toBeGreaterThan(calls);
  });
});

