import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
import * as api from "../api";
import { renderView } from "../testing";
import SchedulersView from "./SchedulersView";

vi.mock("../api");

// Shows the current URL, so a test can read the search params.
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderSchedulers(ui: ReactNode, url = "/schedulers") {
  return renderView(
    <>
      {ui}
      <LocationProbe />
    </>,
    { url }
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

    renderSchedulers(<SchedulersView />);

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

  describe("sorting, as in v0.7.2", () => {
    const header = (name: string) =>
      screen.getByRole("columnheader", { name: new RegExp(`^${name}`) });
    // The entries' task types, top to bottom.
    const typeOrder = () =>
      screen
        .getAllByRole("button", { name: /^(Show|Hide) enqueue history of / })
        .map((b) => b.getAttribute("aria-label")!.split(" of ")[1]);

    it("sorts by next enqueue at first, and says so on the header", async () => {
      vi.mocked(api.listSchedulerEntries).mockResolvedValue({
        entries: [entry, soonerEntry],
      });
      renderSchedulers(<SchedulersView />);
      await screen.findByText("@every 30s");
      expect(typeOrder()).toEqual(["catalog:sync", "report:daily"]);
      expect(header("Next")).toHaveAttribute("aria-sort", "ascending");
      expect(header("Entry ID")).not.toHaveAttribute("aria-sort");
    });

    it.each([
      ["Entry ID", ["report:daily", "catalog:sync"]],
      ["Spec", ["report:daily", "catalog:sync"]],
      ["Type", ["catalog:sync", "report:daily"]],
      ["Payload", ["report:daily", "catalog:sync"]],
      ["Options", ["catalog:sync", "report:daily"]],
      // report:daily was never enqueued: before any time.
      ["Previous", ["report:daily", "catalog:sync"]],
    ])("sorts by %s, and flips on a second click", async (column, order) => {
      vi.mocked(api.listSchedulerEntries).mockResolvedValue({
        entries: [entry, soonerEntry],
      });
      renderSchedulers(<SchedulersView />);
      await screen.findByText("@every 30s");

      fireEvent.click(within(header(column)).getByRole("button"));
      expect(typeOrder()).toEqual(order);
      expect(header(column)).toHaveAttribute("aria-sort", "ascending");
      expect(header("Next")).not.toHaveAttribute("aria-sort");
      fireEvent.click(within(header(column)).getByRole("button"));
      expect(typeOrder()).toEqual([...order].reverse());
      expect(header(column)).toHaveAttribute("aria-sort", "descending");
    });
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

    renderSchedulers(<SchedulersView />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not load scheduler entries: redis is down"
      )
    );
  });

  it("says when there are no entries", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [] });

    renderSchedulers(<SchedulersView />);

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

    renderSchedulers(<SchedulersView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Show enqueue history of report:daily",
      })
    );

    expect(await historyTaskIds("newer")).toEqual(["newer", "older"]);
    expect(api.listSchedulerEnqueueEvents).toHaveBeenCalledWith("entry1");
    // Plain text, as in v0.7.2: the task may be long gone, and its queue
    // is only a guess from the entry's options.
    expect(screen.queryByRole("link", { name: "newer" })).toBeNull();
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

    renderSchedulers(<SchedulersView />, "/schedulers?entry=entry1");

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

    renderSchedulers(<SchedulersView />);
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
