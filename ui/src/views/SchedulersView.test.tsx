import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter, useLocation } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
import { SettingsProvider } from "../settings";
import { createAppTheme } from "../theme";
import * as api from "../api";
import SchedulersView from "./SchedulersView";

vi.mock("../api");

// Shows the current URL, so a test can read the search params.
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderView(ui: ReactNode, url = "/schedulers") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          <MemoryRouter initialEntries={[url]}>
            {ui}
            <LocationProbe />
          </MemoryRouter>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

const entry: api.SchedulerEntry = {
  id: "entry1",
  spec: "0 3 * * *",
  task_type: "report:daily",
  task_payload: '{"format":"csv"}',
  options: ['Queue("reports")'],
  next_enqueue_at: new Date(Date.now() + 3_600_000).toISOString(),
};

const soonerEntry: api.SchedulerEntry = {
  id: "entry2",
  spec: "@every 30s",
  task_type: "catalog:sync",
  task_payload: "{}",
  options: [],
  next_enqueue_at: new Date(Date.now() + 30_000).toISOString(),
  prev_enqueue_at: new Date(Date.now() - 30_000).toISOString(),
};

const location = () => screen.getByTestId("location").textContent;

const historyTable = () =>
  screen.findByRole("table", { name: "Enqueue history of report:daily" });

// The task IDs in the open history, top to bottom.
async function historyTaskIds(waitFor: string): Promise<string[]> {
  const history = await historyTable();
  await within(history).findByText(waitFor);
  return within(history)
    .getAllByRole("row")
    .slice(1) // header
    .map((row) => within(row).getAllByRole("cell").at(-1)?.textContent ?? "");
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("SchedulersView", () => {
  it("lists the entries soonest first, each spec with its words", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({
      entries: [entry, soonerEntry],
    });

    renderView(<SchedulersView />);

    await screen.findByText("@every 30s");
    const table = screen.getByRole("table", { name: "Scheduler entries" });
    const rows = within(table).getAllByRole("row");
    // The spec is in the scheduler's time zone, not the browser's.
    expect(rows[0]).toHaveTextContent("cron time");
    expect(rows.slice(1).map((r) => r.textContent)).toEqual([
      expect.stringContaining("catalog:sync"),
      expect.stringContaining("report:daily"),
    ]);
    expect(within(rows[1]).getByText("@every 30s")).toBeInTheDocument();
    expect(within(rows[1]).getByText("every 30s")).toBeInTheDocument();
    expect(within(rows[2]).getByText("0 3 * * *")).toBeInTheDocument();
    expect(within(rows[2]).getByText("every day at 03:00")).toBeInTheDocument();
    expect(within(rows[2]).getByText("never")).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, el) =>
          el?.textContent === "2 periodic tasks · next: catalog:sync in 29s" ||
          el?.textContent === "2 periodic tasks · next: catalog:sync in 30s"
      )
    ).toBeInTheDocument();
  });

  it("shows the error when the entries can't be fetched", async () => {
    vi.mocked(api.listSchedulerEntries).mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, null, {
        status: 500,
        statusText: "Internal Server Error",
        data: "redis is down",
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
    );

    renderView(<SchedulersView />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not load scheduler entries: redis is down"
      )
    );
  });

  it("says when there are no entries", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [] });

    renderView(<SchedulersView />);

    expect(
      await screen.findByText("No scheduler entries")
    ).toBeInTheDocument();
  });

  it("opens an entry's definition and history in its row, newest first", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [entry] });
    vi.mocked(api.listSchedulerEnqueueEvents).mockResolvedValue({
      events: [
        { task_id: "older", enqueued_at: "2026-12-08T10:00:00Z" },
        { task_id: "newer", enqueued_at: "2026-12-08T10:00:30Z" },
      ],
    });

    renderView(<SchedulersView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Show enqueue history of report:daily",
      })
    );

    expect(await historyTaskIds("newer")).toEqual(["newer", "older"]);
    expect(api.listSchedulerEnqueueEvents).toHaveBeenCalledWith("entry1");
    // Each task links to its details, in the queue the entry enqueues to.
    expect(screen.getByRole("link", { name: "newer" })).toHaveAttribute(
      "href",
      "/queues/reports/tasks/newer"
    );
    expect(location()).toBe("/schedulers?entry=entry1");
    const definition = screen.getByRole("region", {
      name: "Definition of report:daily",
    });
    expect(definition).toHaveTextContent("every day at 03:00");
    expect(definition).toHaveTextContent("cron time");
    expect(definition).toHaveTextContent("local");

    fireEvent.click(
      screen.getByRole("button", { name: "Hide enqueue history of report:daily" })
    );
    expect(location()).toBe("/schedulers");
    expect(
      screen.queryByRole("table", { name: "Enqueue history of report:daily" })
    ).not.toBeInTheDocument();
  });

  it("opens the entry named in ?entry= on load", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({
      entries: [entry, soonerEntry],
    });
    vi.mocked(api.listSchedulerEnqueueEvents).mockResolvedValue({
      events: [{ task_id: "first", enqueued_at: "2026-12-08T10:00:00Z" }],
    });

    renderView(<SchedulersView />, "/schedulers?entry=entry1");

    expect(await historyTaskIds("first")).toEqual(["first"]);
    expect(
      screen.getByRole("button", { name: "Show enqueue history of catalog:sync" })
    ).toHaveAttribute("aria-expanded", "false");
  });

  // As in v0.7.2: the server returns only its latest events, and the history
  // keeps every event seen since the page loaded.
  it("adds newly fetched events to the ones already shown", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [entry] });
    vi.mocked(api.listSchedulerEnqueueEvents)
      .mockResolvedValueOnce({
        events: [
          { task_id: "first", enqueued_at: "2026-12-08T10:00:00Z" },
          { task_id: "second", enqueued_at: "2026-12-08T10:00:30Z" },
        ],
      })
      .mockResolvedValueOnce({
        events: [
          { task_id: "second", enqueued_at: "2026-12-08T10:00:30Z" },
          { task_id: "third", enqueued_at: "2026-12-08T10:01:00Z" },
        ],
      });

    renderView(<SchedulersView />);
    const toggle = await screen.findByRole("button", {
      name: /enqueue history of report:daily/,
    });
    fireEvent.click(toggle);
    expect(await historyTaskIds("second")).toEqual(["second", "first"]);

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(
        screen.queryByRole("table", { name: "Enqueue history of report:daily" })
      ).not.toBeInTheDocument()
    );
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(api.listSchedulerEnqueueEvents).toHaveBeenCalledTimes(2)
    );
    await waitFor(async () =>
      expect(await historyTaskIds("third")).toEqual(["third", "second", "first"])
    );
  });
});
