import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import * as api from "../api";
import { renderView } from "../testing";
import ServersView from "./ServersView";

vi.mock("../api");

// Matches the element whose whole text is text, even when the text is split
// across child elements (numbers set in mono).
const byTextContent = (text: string) => (_: string, el: Element | null) =>
  el?.textContent === text &&
  Array.from(el.children).every((c) => c.textContent !== text);

// The row of a server, found by its toggle.
async function serverRow(hostPID: string): Promise<HTMLElement> {
  const toggle = await screen.findByRole("button", {
    name: new RegExp(`^(Show|Hide) workers of ${hostPID}$`),
  });
  return toggle.closest("tr")!;
}


const startedAt = new Date(Date.now() - 90_000).toISOString();

const server: api.ServerInfo = {
  id: "srv1",
  host: "web-1",
  pid: 4242,
  concurrency: 10,
  queue_priorities: { critical: 6, default: 3, low: 1 },
  strict_priority_enabled: false,
  start_time: startedAt,
  status: "active",
  active_workers: [
    {
      task_id: "3f2a9c1e-7b4d-4e1a-9c2b-5d6e7f8a9b0c",
      queue: "critical",
      task_type: "email:send",
      task_payload: '{"to":"a@example.com"}',
      start_time: startedAt,
    },
    {
      task_id: "report01",
      queue: "default",
      task_type: "report:generate",
      task_payload: "{}",
      start_time: startedAt,
    },
  ],
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("ServersView", () => {
  it("shows a row per server with its status, queues and busy workers", async () => {
    vi.mocked(api.listServers).mockResolvedValue({ servers: [server] });

    renderView(<ServersView />, { url: "/servers" });

    const row = await serverRow("web-1:4242");
    expect(within(row).getByText("running")).toBeInTheDocument();
    // Highest priority first, each a link to its queue.
    const queues = within(row).getAllByRole("link");
    expect(queues.map((q) => q.textContent)).toEqual([
      "critical:6",
      "default:3",
      "low:1",
    ]);
    expect(queues[0]).toHaveAttribute("href", "/queues/critical");
    const busy = within(row).getByRole("meter", {
      name: "Workers busy on web-1:4242",
    });
    expect(busy).toHaveAttribute("aria-valuenow", "2");
    expect(busy).toHaveAttribute("aria-valuemax", "10");
    expect(busy).toHaveTextContent("2/10");
    expect(
      screen.getByText(byTextContent("1 worker server · 2 of 10 workers busy"))
    ).toBeInTheDocument();
  });

  it("opens every server to its running tasks, each linked to its details", async () => {
    vi.mocked(api.listServers).mockResolvedValue({ servers: [server] });

    renderView(<ServersView />, { url: "/servers" });

    const workers = await screen.findByRole("table", {
      name: "Active workers on web-1:4242",
    });
    const rows = within(workers).getAllByRole("row").slice(1); // header
    expect(rows).toHaveLength(2);
    const email = within(rows[0]).getByRole("link", { name: "3f2a9c1e" });
    expect(email).toHaveAttribute(
      "href",
      "/queues/critical/tasks/3f2a9c1e-7b4d-4e1a-9c2b-5d6e7f8a9b0c"
    );
    expect(within(rows[0]).getByText("email:send")).toBeInTheDocument();
    expect(within(rows[0]).getByText('{"to":"a@example.com"}')).toBeInTheDocument();
    expect(
      within(rows[0]).getByRole("link", { name: "critical" })
    ).toHaveAttribute("href", "/queues/critical?status=active");

    fireEvent.click(
      screen.getByRole("button", { name: "Hide workers of web-1:4242" })
    );
    expect(
      screen.queryByRole("table", { name: "Active workers on web-1:4242" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show workers of web-1:4242" })
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the queue priorities and whether strict priority is on", async () => {
    vi.mocked(api.listServers).mockResolvedValue({
      servers: [{ ...server, strict_priority_enabled: true }],
    });

    renderView(<ServersView />, { url: "/servers" });

    const priorities = await screen.findByRole("list", {
      name: "Queue priorities on web-1:4242",
    });
    expect(
      within(priorities)
        .getAllByRole("listitem")
        .map((q) => q.textContent)
    ).toEqual(["critical6", "default3", "low1"]);
    expect(screen.getByText(byTextContent("Strict priority on"))).toBeInTheDocument();
  });

  describe("sorting, as in v0.7.2", () => {
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    const worker = server.active_workers[0];
    const sortable: api.ServerInfo[] = [
      {
        ...server,
        id: "a",
        host: "web-2",
        pid: 1,
        start_time: ago(60_000),
        status: "active",
        queue_priorities: { default: 1 },
        active_workers: [worker],
      },
      {
        ...server,
        id: "b",
        host: "web-1",
        pid: 20,
        start_time: ago(7_200_000),
        status: "stopped",
        queue_priorities: { low: 1 },
        active_workers: [worker, { ...worker, task_id: "t2" }],
      },
      {
        ...server,
        id: "c",
        host: "web-1",
        pid: 3,
        start_time: ago(3_600_000),
        status: "quiet",
        queue_priorities: { critical: 6, low: 1 },
        active_workers: [],
      },
    ];
    const header = (name: string) =>
      within(screen.getByRole("table", { name: "Worker servers" }))
        .getAllByRole("columnheader", { name: new RegExp(`^${name}`) })[0];
    // The servers' Host:PID, top to bottom.
    const serverOrder = () =>
      screen
        .getAllByRole("button", { name: /^(Show|Hide) workers of / })
        .map((b) => b.getAttribute("aria-label")!.split(" of ")[1]);

    it("sorts by host and PID at first, and says so on the header", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: sortable });
      renderView(<ServersView />, { url: "/servers" });
      await serverRow("web-2:1");
      expect(serverOrder()).toEqual(["web-1:3", "web-1:20", "web-2:1"]);
      expect(header("Host:PID")).toHaveAttribute("aria-sort", "ascending");
      expect(header("Started")).not.toHaveAttribute("aria-sort");
    });

    it.each([
      ["Host:PID", ["web-1:3", "web-1:20", "web-2:1"]],
      ["Started", ["web-1:20", "web-1:3", "web-2:1"]],
      ["Status", ["web-2:1", "web-1:3", "web-1:20"]],
      ["Queues", ["web-1:3", "web-2:1", "web-1:20"]],
      ["Workers busy", ["web-1:3", "web-2:1", "web-1:20"]],
    ])("sorts by %s, and flips on a second click", async (column, order) => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: sortable });
      renderView(<ServersView />, { url: "/servers" });
      await serverRow("web-2:1");
      if (column !== "Host:PID") {
        fireEvent.click(within(header(column)).getByRole("button"));
        expect(serverOrder()).toEqual(order);
        expect(header(column)).toHaveAttribute("aria-sort", "ascending");
        expect(header("Host:PID")).not.toHaveAttribute("aria-sort");
      }
      fireEvent.click(within(header(column)).getByRole("button"));
      expect(serverOrder()).toEqual([...order].reverse());
      expect(header(column)).toHaveAttribute("aria-sort", "descending");
    });
  });

  it("says when a server is idle", async () => {
    vi.mocked(api.listServers).mockResolvedValue({
      servers: [{ ...server, active_workers: [] }],
    });

    renderView(<ServersView />, { url: "/servers" });

    expect(await screen.findByText("Idle")).toBeInTheDocument();
  });

  it("says when no server is running", async () => {
    vi.mocked(api.listServers).mockResolvedValue({ servers: [] });

    renderView(<ServersView />, { url: "/servers" });

    expect(await screen.findByText("No servers running")).toBeInTheDocument();
  });

  it("shows the load error when the servers can't be fetched", async () => {
    vi.mocked(api.listServers).mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, null, {
        status: 500,
        statusText: "Internal Server Error",
        data: "redis is down",
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
    );

    renderView(<ServersView />, { url: "/servers" });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not load servers: redis is down"
      )
    );
  });
});
