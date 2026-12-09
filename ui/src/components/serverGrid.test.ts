import { describe, expect, it } from "vitest";
import { ServerInfo } from "../api";
import {
  buildServerGrid,
  GridCell,
  selectedServers,
  splitHostNames,
  utilizationLevel,
} from "./serverGrid";

let nextPID = 100;
// A Server on host serving queues, with busy[q] Workers running tasks of
// queue q.
function server(
  host: string,
  queues: string[],
  concurrency: number,
  busy: Record<string, number> = {},
  status = "active"
): ServerInfo {
  const pid = nextPID++;
  return {
    id: `${host}:${pid}`,
    host,
    pid,
    concurrency,
    queue_priorities: Object.fromEntries(queues.map((q) => [q, 1])),
    strict_priority_enabled: false,
    start_time: "2026-12-09T00:00:00Z",
    status,
    active_workers: Object.entries(busy).flatMap(([queue, n]) =>
      Array.from({ length: n }, (_, i) => ({
        task_id: `${queue}-${pid}-${i}`,
        queue,
        task_type: "t",
        task_payload: "{}",
        start_time: "2026-12-09T00:00:00Z",
      }))
    ),
  };
}

// busy/capacity of a cell, or "—" for no Server.
const numbers = (c: GridCell | null) => (c ? `${c.busy}/${c.capacity}` : "—");

describe("buildServerGrid", () => {
  it("has a row per queue and a column per Host, both by name, each cell Busy/Capacity of its Servers", () => {
    const pod1 = "delivery-server-774d66f9bd-9tms8";
    const pod2 = "delivery-server-774d66f9bd-gvhmw";
    const grid = buildServerGrid([
      server(pod2, ["delivery_google_ads"], 5, { delivery_google_ads: 2 }),
      server(pod1, ["delivery_facebook"], 1, { delivery_facebook: 1 }),
      server(pod1, ["delivery_google_ads"], 5),
      server(pod2, ["delivery_facebook"], 1),
    ]);

    expect(grid.hosts).toEqual([pod1, pod2]);
    expect(grid.rows.map((r) => r.queue)).toEqual([
      "delivery_facebook",
      "delivery_google_ads",
    ]);
    expect(grid.rows.map((r) => r.cells.map(numbers))).toEqual([
      ["1/1", "0/1"],
      ["0/5", "2/5"],
    ]);
    expect(grid.rows.map((r) => r.cells.map((c) => c?.level))).toEqual([
      ["full", "idle"],
      ["idle", "busy"],
    ]);
    expect(grid.rows[1].cells[1]?.servers.map((s) => s.host)).toEqual([pod2]);
  });

  it("totals each queue over every Host, and each Host and the grid counting every Server once", () => {
    const grid = buildServerGrid([
      server("web-1", ["a"], 5, { a: 1 }),
      server("web-1", ["b"], 1),
      server("web-2", ["a"], 5, { a: 4 }),
      server("web-2", ["b"], 1, { b: 1 }),
    ]);

    expect(grid.rows.map((r) => numbers(r.total))).toEqual(["5/10", "1/2"]);
    expect(grid.hostTotals.map(numbers)).toEqual(["1/6", "5/6"]);
    expect(numbers(grid.total)).toEqual("6/12");
    expect(grid.total.servers).toHaveLength(4);
    expect(grid.rows[0].total.level).toBe("busy");
  });

  it("marks Shared capacity on the queue cells, and does not add a shared Server's Capacity twice", () => {
    // tools/seed: one Server, 4 Workers, two queues.
    const grid = buildServerGrid([
      server("mac.local", ["default", "critical"], 4, { default: 2 }),
    ]);

    expect(grid.rows.map((r) => [r.queue, numbers(r.cells[0]), r.cells[0]?.shared])).toEqual([
      ["critical", "0/4", true],
      ["default", "2/4", true],
    ]);
    expect(grid.rows.map((r) => r.total.shared)).toEqual([true, true]);
    // A Host's and the grid's Capacity are exact: no Server counts twice.
    expect(numbers(grid.hostTotals[0])).toBe("2/4");
    expect(grid.hostTotals[0].shared).toBe(false);
    expect(numbers(grid.total)).toBe("2/4");
    expect(grid.total.shared).toBe(false);
  });

  it("is full where every Server behind a cell is out of Workers, though the queue's own share is low", () => {
    const grid = buildServerGrid([
      server("web-1", ["a", "b"], 4, { a: 2, b: 2 }),
      server("web-2", ["a", "b"], 4, { a: 2, b: 2 }),
      server("web-2", ["a"], 2, { a: 1 }),
    ]);

    // web-1: its one Server is out of Workers, so a and b both wait.
    expect(grid.rows.map((r) => [numbers(r.cells[0]), r.cells[0]?.level])).toEqual([
      ["2/4", "full"],
      ["2/4", "full"],
    ]);
    expect(grid.rows.map((r) => r.cells[0]?.saturated)).toEqual([true, true]);
    // web-2: a still has a Worker free on its second Server.
    expect(grid.rows[0].cells[1]?.level).toBe("busy");
    expect(grid.rows[0].cells[1]?.saturated).toBe(false);
    expect(grid.rows[1].cells[1]?.level).toBe("full");
    // The totals follow the same rule.
    expect(grid.rows[0].total.level).toBe("busy");
    expect(grid.rows[1].total.level).toBe("full");
    expect(grid.hostTotals.map((c) => c.level)).toEqual(["full", "nearFull"]);
  });

  it("leaves a cell empty where no Server on the Host serves the queue", () => {
    const grid = buildServerGrid([
      server("pod-a", ["x", "y"], 2),
      server("pod-b", ["x"], 2),
    ]);
    expect(grid.rows.map((r) => r.cells.map(numbers))).toEqual([
      ["0/2", "0/2"],
      ["0/2", "—"],
    ]);
  });

  it("warns on every cell behind which a Server is not active", () => {
    const grid = buildServerGrid([
      server("web-1", ["a"], 1),
      server("web-1", ["a"], 1, {}, "stopped"),
      server("web-2", ["a"], 1),
      server("web-2", ["b"], 1, {}, "closed"),
    ]);
    expect(grid.rows.map((r) => r.cells.map((c) => c?.warning))).toEqual([
      [true, false],
      [undefined, true],
    ]);
    expect(grid.rows.map((r) => r.total.warning)).toEqual([true, true]);
    expect(grid.hostTotals.map((c) => c.warning)).toEqual([true, true]);
    expect(grid.total.warning).toBe(true);
  });

  it("has no rows, columns or Capacity without Servers", () => {
    const grid = buildServerGrid([]);
    expect(grid).toMatchObject({ hosts: [], rows: [], hostTotals: [] });
    expect(numbers(grid.total)).toBe("0/0");
    expect(grid.total.level).toBe("idle");
  });

  it("has no Shared capacity where every Server serves the one queue", () => {
    const grid = buildServerGrid([server("web-1", ["a"], 2), server("web-1", ["a"], 3)]);
    expect(numbers(grid.rows[0].cells[0])).toBe("0/5");
    expect(grid.rows[0].cells[0]?.shared).toBe(false);
  });
});

describe("splitHostNames", () => {
  it("shows the common start of the Host names once, cut at its last separator", () => {
    expect(
      splitHostNames([
        "delivery-server-774d66f9bd-9tms8",
        "delivery-server-774d66f9bd-gvhmw",
      ])
    ).toEqual({
      prefix: "delivery-server-774d66f9bd-",
      labels: ["9tms8", "gvhmw"],
    });
  });

  it("cuts at a dot or an underscore too, never inside a word", () => {
    expect(splitHostNames(["web1.prod.local", "web2.prod.local"])).toEqual({
      prefix: "",
      labels: ["web1.prod.local", "web2.prod.local"],
    });
    expect(splitHostNames(["node.a_1", "node.a_2", "node.b"])).toEqual({
      prefix: "node.",
      labels: ["a_1", "a_2", "b"],
    });
    expect(splitHostNames(["worker_eu_1", "worker_eu_2"])).toEqual({
      prefix: "worker_eu_",
      labels: ["1", "2"],
    });
  });

  it("keeps full names for one Host, or when nothing common ends at a separator", () => {
    expect(splitHostNames(["delivery-server-774d66f9bd-9tms8"])).toEqual({
      prefix: "",
      labels: ["delivery-server-774d66f9bd-9tms8"],
    });
    expect(splitHostNames(["web1", "web2"])).toEqual({
      prefix: "",
      labels: ["web1", "web2"],
    });
    expect(splitHostNames([])).toEqual({ prefix: "", labels: [] });
  });

  it("keeps full names when the cut would leave a Host with no label", () => {
    expect(splitHostNames(["web-", "web-2"])).toEqual({
      prefix: "",
      labels: ["web-", "web-2"],
    });
  });
});

describe("utilizationLevel", () => {
  it.each([
    [0, 4, "idle"],
    [1, 4, "busy"],
    [2, 4, "busy"],
    [3, 4, "nearFull"],
    [4, 4, "full"],
    [5, 4, "full"],
    [0, 1, "idle"],
    [1, 1, "full"],
    [74, 100, "busy"],
    [75, 100, "nearFull"],
    [99, 100, "nearFull"],
  ] as const)("%i of %i workers busy is %s", (busy, capacity, level) => {
    expect(utilizationLevel(busy, capacity)).toBe(level);
  });

  it("is full when every server behind it is out of workers, whatever the queue's own share", () => {
    expect(utilizationLevel(2, 4, true)).toBe("full");
    expect(utilizationLevel(0, 4, true)).toBe("full");
  });

  it("is idle with no Capacity and nothing Busy, and full with something Busy", () => {
    expect(utilizationLevel(0, 0)).toBe("idle");
    expect(utilizationLevel(1, 0)).toBe("full");
  });
});

describe("selectedServers", () => {
  const ids = (servers: ServerInfo[]) => servers.map((s) => s.id);
  const a1 = server("web-1", ["a"], 1);
  const ab1 = server("web-1", ["a", "b"], 2);
  const b2 = server("web-2", ["b"], 1);
  const grid = buildServerGrid([a1, ab1, b2]);

  it("gives the Servers behind a cell, a queue's total or a Host's total", () => {
    expect(ids(selectedServers(grid, { host: "web-1", queue: "b" }))).toEqual([ab1.id]);
    expect(ids(selectedServers(grid, { host: null, queue: "b" }))).toEqual([ab1.id, b2.id]);
    expect(ids(selectedServers(grid, { host: "web-1", queue: null }))).toEqual([a1.id, ab1.id]);
  });

  it("gives none for a selection that matches no Server", () => {
    expect(selectedServers(grid, { host: "web-2", queue: "a" })).toEqual([]);
    expect(selectedServers(grid, { host: "web-9", queue: "a" })).toEqual([]);
    expect(selectedServers(grid, { host: null, queue: "zzz" })).toEqual([]);
    expect(selectedServers(grid, { host: "web-9", queue: null })).toEqual([]);
    expect(selectedServers(buildServerGrid([]), { host: null, queue: "a" })).toEqual([]);
  });
});
