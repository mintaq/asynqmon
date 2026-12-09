// The queue × Host grid of the Servers page, worked out from /api/servers
// alone. Terms (Host, Server, Worker, Capacity, Busy, Shared capacity) are
// GLOSSARY.md's.
import { ServerInfo } from "../api";

// One cell of the grid: the Servers behind it and what they add up to.
export interface GridCell {
  busy: number;
  capacity: number;
  level: UtilizationLevel;
  // A queue's cell with a Server that serves other queues too: Capacity is
  // then an upper bound, not Workers set aside for the queue. Always false
  // on a Host's or the grid's total, which count every Server once.
  shared: boolean;
  // Every Server behind the cell is out of Workers, so a new task of the
  // cell's queues waits: the cell is full whatever its own Busy.
  saturated: boolean;
  // A Server behind the cell is not active (new, stopped, closed).
  warning: boolean;
  servers: ServerInfo[];
}

export interface GridRow {
  queue: string;
  // One per Host, in the order of ServerGrid.hosts; null where no Server on
  // that Host serves the queue.
  cells: (GridCell | null)[];
  total: GridCell; // over every Host
}

export interface ServerGrid {
  hosts: string[]; // by name
  rows: GridRow[]; // one per queue, by name
  hostTotals: GridCell[]; // over every queue, in the order of hosts
  total: GridCell; // every Server
}

const byName = (a: string, b: string) => a.localeCompare(b);

// makeCell adds up the Servers behind a cell, busy of whose Workers run a
// task the cell counts.
function makeCell(
  busy: number,
  servers: ServerInfo[],
  shared: boolean
): GridCell {
  const capacity = servers.reduce((n, s) => n + s.concurrency, 0);
  const saturated =
    servers.length > 0 &&
    servers.every((s) => s.active_workers.length >= s.concurrency);
  return {
    busy,
    capacity,
    level: utilizationLevel(busy, capacity, saturated),
    saturated,
    shared,
    warning: servers.some((s) => s.status !== "active"),
    servers,
  };
}

// A queue's cell over servers, which all serve it: Busy counts only the
// Workers running its tasks.
function queueCell(queue: string, servers: ServerInfo[]): GridCell {
  const busy = servers.reduce(
    (n, s) => n + s.active_workers.filter((w) => w.queue === queue).length,
    0
  );
  const shared = servers.some(
    (s) => Object.keys(s.queue_priorities).length > 1
  );
  return makeCell(busy, servers, shared);
}

// A cell over servers whatever queue they serve: every Worker counts, and
// every Server once.
function serversCell(servers: ServerInfo[]): GridCell {
  const busy = servers.reduce((n, s) => n + s.active_workers.length, 0);
  return makeCell(busy, servers, false);
}

// buildServerGrid lays servers out as one row per queue and one column per
// Host.
export function buildServerGrid(servers: ServerInfo[]): ServerGrid {
  const hosts = Array.from(new Set(servers.map((s) => s.host))).sort(byName);
  const queues = Array.from(
    new Set(servers.flatMap((s) => Object.keys(s.queue_priorities)))
  ).sort(byName);
  const serves = (s: ServerInfo, q: string) =>
    Object.prototype.hasOwnProperty.call(s.queue_priorities, q);
  const rows = queues.map((queue) => ({
    queue,
    cells: hosts.map((host) => {
      const behind = servers.filter((s) => s.host === host && serves(s, queue));
      return behind.length ? queueCell(queue, behind) : null;
    }),
    total: queueCell(queue, servers.filter((s) => serves(s, queue))),
  }));
  const hostTotals = hosts.map((host) =>
    serversCell(servers.filter((s) => s.host === host))
  );
  return { hosts, rows, hostTotals, total: serversCell(servers) };
}

// What is selected in the grid: a cell (host and queue), a queue's total
// (queue alone) or a Host's total (host alone).
export interface GridSelection {
  host: string | null;
  queue: string | null;
}

// selectedServers gives the Servers behind the selected cell or total;
// none when nothing in the grid matches it any more.
export function selectedServers(
  grid: ServerGrid,
  { host, queue }: GridSelection
): ServerInfo[] {
  const h = host === null ? -1 : grid.hosts.indexOf(host);
  const row = grid.rows.find((r) => r.queue === queue);
  if (host !== null && queue !== null) {
    return (row && h >= 0 && row.cells[h]?.servers) || [];
  }
  if (queue !== null) return row?.total.servers ?? [];
  return (h >= 0 && grid.hostTotals[h].servers) || [];
}

// How much of a cell's Capacity is Busy. Full means a new task of the
// queue has to wait for a Worker.
export type UtilizationLevel = "idle" | "busy" | "nearFull" | "full";

// From this share of the Capacity on, a cell is near full.
const NEAR_FULL = 0.75;

// splitHostNames shortens the column headers of several Hosts of one
// deployment (pods "delivery-server-774d66f9bd-9tms8" and "…-gvhmw"): the
// start their names share, up to its last "-", "." or "_", is shown once
// as prefix, and labels holds what is left of each name. One Host, or no
// common start ending at a separator, keeps every name whole.
export function splitHostNames(hosts: string[]): {
  prefix: string;
  labels: string[];
} {
  const whole = { prefix: "", labels: hosts };
  if (hosts.length < 2) return whole;
  let common = hosts[0];
  for (const h of hosts.slice(1)) {
    let i = 0;
    while (i < common.length && i < h.length && common[i] === h[i]) i++;
    common = common.slice(0, i);
  }
  const cut = Math.max(
    common.lastIndexOf("-"),
    common.lastIndexOf("."),
    common.lastIndexOf("_")
  );
  if (cut < 0) return whole;
  const prefix = common.slice(0, cut + 1);
  const labels = hosts.map((h) => h.slice(prefix.length));
  return labels.some((l) => l === "") ? whole : { prefix, labels };
}

// utilizationLevel says how busy a cell is. saturated is true when every
// Server behind the cell is out of Workers: with Shared capacity the
// queue's own share can be low while its tasks still wait.
export function utilizationLevel(
  busy: number,
  capacity: number,
  saturated = false
): UtilizationLevel {
  if (busy === 0 && !(capacity > 0 && saturated)) return "idle";
  if (saturated || busy >= capacity) return "full";
  return busy / capacity >= NEAR_FULL ? "nearFull" : "busy";
}
