import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router";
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

    renderView(<ServersView />, { url: "/servers?view=table" });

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
      screen.getByText(byTextContent("1 host · 1 server · 3 queues · 2 of 10 workers busy"))
    ).toBeInTheDocument();
  });

  it("opens every server to its running tasks, each linked to its details", async () => {
    vi.mocked(api.listServers).mockResolvedValue({ servers: [server] });

    renderView(<ServersView />, { url: "/servers?view=table" });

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

    renderView(<ServersView />, { url: "/servers?view=table" });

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
      renderView(<ServersView />, { url: "/servers?view=table" });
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
      renderView(<ServersView />, { url: "/servers?view=table" });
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

    renderView(<ServersView />, { url: "/servers?view=table" });

    expect(await screen.findByText("Idle")).toBeInTheDocument();
  });

  it.each(["/servers", "/servers?view=table"])("says when no server is running (%s)", async (url) => {
    vi.mocked(api.listServers).mockResolvedValue({ servers: [] });

    renderView(<ServersView />, { url });

    expect(await screen.findByText("No servers running")).toBeInTheDocument();
  });

  it.each(["/servers", "/servers?view=table"])("shows the load error when the servers can't be fetched (%s)", async (url) => {
    vi.mocked(api.listServers).mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, null, {
        status: 500,
        statusText: "Internal Server Error",
        data: "redis is down",
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
    );

    renderView(<ServersView />, { url });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not load servers: redis is down"
      )
    );
  });

  describe("the queue × host grid", () => {
    const pod1 = "delivery-server-774d66f9bd-9tms8";
    const pod2 = "delivery-server-774d66f9bd-gvhmw";
    const busyOn = (queue: string, n: number): api.WorkerInfo[] =>
      Array.from({ length: n }, (_, i) => ({
        task_id: `${queue}-${i}`,
        queue,
        task_type: "deliver",
        task_payload: "{}",
        start_time: startedAt,
      }));
    const fleet: api.ServerInfo[] = [
      {
        ...server,
        id: "s1",
        host: pod1,
        pid: 11,
        concurrency: 1,
        queue_priorities: { delivery_facebook: 1 },
        active_workers: busyOn("delivery_facebook", 1),
      },
      {
        ...server,
        id: "s2",
        host: pod1,
        pid: 12,
        concurrency: 5,
        queue_priorities: { delivery_google_ads: 1 },
        active_workers: [],
      },
      {
        ...server,
        id: "s3",
        host: pod2,
        pid: 21,
        concurrency: 1,
        status: "stopped",
        queue_priorities: { delivery_facebook: 1 },
        active_workers: [],
      },
      {
        ...server,
        id: "s4",
        host: pod2,
        pid: 22,
        concurrency: 4,
        queue_priorities: { delivery_google_ads: 2, delivery_tiktok: 1 },
        active_workers: busyOn("delivery_google_ads", 2),
      },
    ];

    function LocationProbe() {
      const location = useLocation();
      return <div data-testid="location">{location.pathname + location.search}</div>;
    }
    const renderServers = (url = "/servers") =>
      renderView(
        <>
          <ServersView />
          <LocationProbe />
        </>,
        { url }
      );
    const location = () => screen.getByTestId("location").textContent;
    const grid = () =>
      screen.findByRole("table", { name: "Workers busy by queue and host" });

    it("is the default view: a row per queue, a column per host, the common start of the host names shown once", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();

      const table = await grid();
      expect(
        screen.getByText(byTextContent("2 hosts · 4 servers · 3 queues · 3 of 11 workers busy"))
      ).toBeInTheDocument();
      expect(screen.getByText(byTextContent("hosts: delivery-server-774d66f9bd-…"))).toBeInTheDocument();
      expect(
        within(table).getAllByRole("columnheader").map((h) => h.textContent)
      ).toEqual(["Queue", "9tms8", "gvhmw", "All hosts"]);
      const rows = within(table).getAllByRole("row").slice(1);
      expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual([
        "delivery_facebook",
        "delivery_google_ads",
        "delivery_tiktok",
        "All queues",
      ]);
      expect(within(rows[0]).getByRole("link", { name: "delivery_facebook" })).toHaveAttribute(
        "href",
        "/queues/delivery_facebook"
      );
      // Busy/capacity per cell, "—" where no server serves the queue, a
      // star on shared capacity.
      expect(rows.map((r) => within(r).getAllByRole("cell").map((c) => c.textContent))).toEqual([
        ["1/1", "0/1", "1/2"],
        ["0/5", "2/4*", "2/9*"],
        ["—", "0/4*", "0/4*"],
        ["1/6", "2/5", "3/11"],
      ]);
      expect(screen.queryByRole("table", { name: "Worker servers" })).not.toBeInTheDocument();
    });

    it("names every cell with its numbers, level and warnings", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();
      await grid();

      // The numbers, then every server behind the cell, as in its tooltip.
      const started = "started \\S+ ago";
      for (const name of [
        `delivery_facebook on ${pod1}: 1 of 1 worker busy, full; servers: PID 11 running, 1/1 busy, ${started}`,
        `delivery_facebook on ${pod2}: 0 of 1 worker busy, idle, a server is not running; servers: PID 21 stopped, 0/1 busy, ${started}`,
        `delivery_google_ads on ${pod2}: 2 of 4 workers busy \\(shared capacity\\), busy; servers: PID 22 running, 2/4 busy, ${started}`,
        `delivery_facebook on all hosts: 1 of 2 workers busy, busy, a server is not running; servers: ${pod1}:11 running, 1/1 busy, ${started}; ${pod2}:21 stopped, 0/1 busy, ${started}`,
        `All queues on ${pod2}: 2 of 5 workers busy, busy, a server is not running; servers: PID 21 stopped, 0/1 busy, ${started}; PID 22 running, 2/4 busy, ${started}`,
      ]) {
        expect(
          screen.getByRole("button", { name: new RegExp(`^${name}$`) })
        ).toHaveAttribute("aria-pressed", "false");
      }
      expect(
        screen.getByRole("img", { name: `delivery_tiktok on ${pod1}: no server` })
      ).toHaveTextContent("—");
      expect(
        screen.getByRole("img", {
          name: /^All queues on all hosts: 3 of 11 workers busy, busy, a server is not running; servers: /,
        })
      ).toBeInTheDocument();
      const legend = screen.getByRole("list", { name: "Legend" });
      expect(within(legend).getAllByRole("listitem").map((i) => i.textContent)).toEqual([
        "idle",
        "busy",
        "near full",
        "full",
        "—no server",
        "server not running",
        "*shared capacity: the server also serves other queues, so this is an upper bound",
      ]);
    });

    it("says why a cell is full when its shared servers are out of workers", async () => {
      vi.mocked(api.listServers).mockResolvedValue({
        servers: [
          {
            ...server,
            concurrency: 2,
            queue_priorities: { a: 1, b: 1 },
            active_workers: [...busyOn("a", 1), ...busyOn("b", 1)],
          },
        ],
      });
      renderServers();
      await grid();
      expect(
        screen.getByRole("button", {
          name: /^a on web-1: 1 of 2 workers busy \(shared capacity\), full \(every server here is out of workers\); servers: PID 4242 running, 2\/2 busy, /,
        })
      ).toHaveTextContent("1/2*");
    });

    it("lists the servers behind a cell in its tooltip", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();
      await grid();

      fireEvent.mouseOver(
        screen.getByRole("button", { name: new RegExp(`^delivery_facebook on ${pod2}:`) })
      );
      const tooltip = await screen.findByRole("tooltip");
      expect(tooltip).toHaveTextContent("delivery_facebook");
      expect(tooltip).toHaveTextContent(pod2);
      expect(tooltip).toHaveTextContent("0/1");
      expect(tooltip).toHaveTextContent("PID 21 stopped, 0/1 busy, started");
    });

    // The servers shown below the grid, by Host:PID.
    const selectedServers = (region: HTMLElement) =>
      within(region)
        .getAllByRole("button", { name: /^(Show|Hide) workers of / })
        .map((b) => b.getAttribute("aria-label")!.split(" of ")[1]);
    const cellButton = (name: string) =>
      screen.getByRole("button", { name: new RegExp(`^${name}:`) });

    it("shows a cell's servers below the grid, in ?host=&queue=, until clicked again", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();
      await grid();

      fireEvent.click(cellButton(`delivery_google_ads on ${pod2}`));
      expect(location()).toBe(
        `/servers?host=${pod2}&queue=delivery_google_ads`
      );
      expect(cellButton(`delivery_google_ads on ${pod2}`)).toHaveAttribute("aria-pressed", "true");
      const region = screen.getByRole("region", {
        name: `Servers on ${pod2} serving delivery_google_ads`,
      });
      expect(selectedServers(region)).toEqual([`${pod2}:22`]);
      // The servers' rows as in the table: every worker of the server.
      expect(
        within(region).getByRole("table", { name: `Active workers on ${pod2}:22` })
      ).toBeInTheDocument();

      fireEvent.click(cellButton(`delivery_google_ads on ${pod2}`));
      expect(location()).toBe("/servers");
      expect(screen.queryByRole("region", { name: /^Servers / })).not.toBeInTheDocument();
    });

    it("shows a queue's or a host's servers from its total, and hides them on Close", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();
      await grid();

      fireEvent.click(cellButton("delivery_facebook on all hosts"));
      expect(location()).toBe("/servers?queue=delivery_facebook");
      let region = screen.getByRole("region", { name: "Servers serving delivery_facebook" });
      expect(selectedServers(region)).toEqual([`${pod1}:11`, `${pod2}:21`]);

      fireEvent.click(cellButton(`All queues on ${pod1}`));
      expect(location()).toBe(`/servers?host=${pod1}`);
      expect(cellButton("delivery_facebook on all hosts")).toHaveAttribute("aria-pressed", "false");
      region = screen.getByRole("region", { name: `Servers on ${pod1}` });
      expect(selectedServers(region)).toEqual([`${pod1}:11`, `${pod1}:12`]);

      fireEvent.click(within(region).getByRole("button", { name: "Close" }));
      expect(location()).toBe("/servers");
      expect(screen.queryByRole("region", { name: /^Servers / })).not.toBeInTheDocument();
    });

    it("keeps the selection on reload and across polls, and says when no server matches it any more", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      const { client } = renderServers(`/servers?host=${pod2}&queue=delivery_facebook`);
      await grid();
      const region = () =>
        screen.getByRole("region", { name: `Servers on ${pod2} serving delivery_facebook` });
      expect(selectedServers(region())).toEqual([`${pod2}:21`]);

      // The next poll: pod2's facebook server is gone.
      vi.mocked(api.listServers).mockResolvedValue({
        servers: fleet.filter((s) => s.id !== "s3"),
      });
      await act(() => client.refetchQueries());

      expect(location()).toBe(`/servers?host=${pod2}&queue=delivery_facebook`);
      await waitFor(() =>
        expect(region()).toHaveTextContent(
          `No server on ${pod2} serves delivery_facebook right now.`
        )
      );
      expect(screen.getByRole("img", { name: `delivery_facebook on ${pod2}: no server` })).toBeInTheDocument();
      fireEvent.click(within(region()).getByRole("button", { name: "Close" }));
      expect(location()).toBe("/servers");
    });

    it("keeps the selection and its Close when no server is left at all", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      const { client } = renderServers(`/servers?queue=delivery_facebook`);
      await grid();
      vi.mocked(api.listServers).mockResolvedValue({ servers: [] });
      await act(() => client.refetchQueries());

      await screen.findByText("No servers running");
      const region = screen.getByRole("region", { name: "Servers serving delivery_facebook" });
      expect(region).toHaveTextContent("No server serves delivery_facebook right now.");
      fireEvent.click(within(region).getByRole("button", { name: "Close" }));
      expect(location()).toBe("/servers");
    });

    it("ignores the selection in the table view", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers(`/servers?view=table&queue=delivery_facebook`);
      const table = await screen.findByRole("table", { name: "Worker servers" });
      expect(
        await within(table).findAllByRole("button", { name: /^(Show|Hide) workers of / })
      ).toHaveLength(4);
      expect(screen.queryByRole("region", { name: /^Servers / })).not.toBeInTheDocument();
    });

    it("switches to the table and back, in ?view=", async () => {
      vi.mocked(api.listServers).mockResolvedValue({ servers: fleet });
      renderServers();
      await grid();

      fireEvent.click(screen.getByRole("button", { name: "Table" }));
      expect(location()).toBe("/servers?view=table");
      expect(await screen.findByRole("table", { name: "Worker servers" })).toBeInTheDocument();
      expect(
        screen.queryByRole("table", { name: "Workers busy by queue and host" })
      ).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(screen.getByRole("button", { name: "Grid" }));
      expect(location()).toBe("/servers");
      expect(await grid()).toBeInTheDocument();
    });
  });
});
