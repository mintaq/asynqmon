import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { AxiosError, AxiosResponse } from "axios";
import { SettingsProvider } from "../settings";
import { createAppTheme } from "../theme";
import * as api from "../api";
import RedisInfoView from "./RedisInfoView";

vi.mock("../api");

function renderView(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>{ui}</ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
  return client;
}

function httpError(status: number, data = ""): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    "ERR_BAD_RESPONSE",
    undefined,
    undefined,
    { status, data } as AxiosResponse
  );
}

const redisInfo = {
  redis_version: "7.2.4",
  redis_mode: "standalone",
  role: "master",
  uptime_in_days: "3",
  used_memory_human: "1.5M",
  used_memory_peak_human: "2M",
  maxmemory_human: "0B",
  mem_fragmentation_ratio: "1.1",
  connected_clients: "4",
  blocked_clients: "1",
  connected_slaves: "0",
  rejected_connections: "0",
  rdb_last_save_time: "1765180000",
  rdb_changes_since_last_save: "12",
  rdb_last_bgsave_status: "ok",
  aof_enabled: "0",
} as api.RedisInfo;

const rawInfo = [
  "# Server",
  "redis_version:7.2.4",
  "redis_mode:standalone",
  "",
  "# Clients",
  "connected_clients:4",
  "blocked_clients:1",
  "",
  "# Memory",
  "used_memory_human:1.5M",
].join("\r\n");

const single: api.RedisInfoResponse = {
  address: "localhost:6379",
  info: redisInfo,
  raw_info: rawInfo,
  cluster: false,
  raw_cluster_nodes: "",
  queue_locations: null,
};

// The value shown next to label in the region named panel.
function fact(panel: string, label: string) {
  const region = screen.getByRole("region", { name: panel });
  return within(region).getByText(label).nextSibling;
}

// The INFO table's body rows, as [section, key, value].
function infoRows() {
  const table = screen.getByRole("table", { name: /INFO/ });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .queryAllByRole("cell")
        .map((c) => c.textContent)
    );
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("RedisInfoView", () => {
  it("shows the figures of a single Redis server in four panels", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(single);

    renderView(<RedisInfoView />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Redis" })
    ).toBeInTheDocument();
    expect((await screen.findByText(/· up/)).textContent).toBe(
      "localhost:6379 · Redis 7.2.4 · up 3 days"
    );
    expect(fact("Server", "Version")).toHaveTextContent("7.2.4");
    expect(fact("Server", "Mode")).toHaveTextContent("standalone");
    expect(fact("Server", "Role")).toHaveTextContent("master");
    expect(fact("Server", "Uptime")).toHaveTextContent("3 days");
    expect(fact("Memory", "Used")).toHaveTextContent("1.5M");
    expect(fact("Memory", "Peak")).toHaveTextContent("2M");
    expect(fact("Memory", "Max")).toHaveTextContent("no limit");
    expect(fact("Memory", "Fragmentation")).toHaveTextContent("1.1");
    expect(fact("Connections", "Clients")).toHaveTextContent("4");
    expect(fact("Connections", "Blocked clients")).toHaveTextContent("1");
    expect(fact("Connections", "Replicas")).toHaveTextContent("0");
    expect(fact("Connections", "Rejected")).toHaveTextContent("0");
    expect(fact("Persistence", "Last save")).toHaveTextContent(/ago$/);
    expect(fact("Persistence", "Changes since")).toHaveTextContent("12");
    expect(fact("Persistence", "Last save status")).toHaveTextContent("ok");
    expect(fact("Persistence", "AOF")).toHaveTextContent("off");
  });

  it("shows the whole INFO output as a key/value table", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(single);

    renderView(<RedisInfoView />);

    expect(await screen.findByRole("table", { name: "INFO" })).toBeInTheDocument();
    expect(infoRows()).toEqual([
      ["Server", "redis_version", "7.2.4"],
      ["Server", "redis_mode", "standalone"],
      ["Clients", "connected_clients", "4"],
      ["Clients", "blocked_clients", "1"],
      ["Memory", "used_memory_human", "1.5M"],
    ]);
    const panel = screen.getByRole("region", { name: "INFO" });
    expect(within(panel).getByText("5/5")).toBeInTheDocument();
  });

  it("filters INFO by key or value, and by section", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(single);

    renderView(<RedisInfoView />);
    await screen.findByRole("table", { name: "INFO" });
    const panel = screen.getByRole("region", { name: "INFO" });

    fireEvent.change(screen.getByLabelText("Filter INFO keys and values"), {
      target: { value: "CLIENTS" },
    });
    expect(infoRows()).toEqual([
      ["Clients", "connected_clients", "4"],
      ["Clients", "blocked_clients", "1"],
    ]);
    expect(within(panel).getByText("2/5")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter INFO keys and values"), {
      target: { value: "standalone" },
    });
    expect(infoRows()).toEqual([["Server", "redis_mode", "standalone"]]);

    fireEvent.change(screen.getByLabelText("Filter INFO keys and values"), {
      target: { value: "" },
    });
    const sections = within(panel).getByRole("group", { name: "INFO section" });
    expect(
      within(sections).getAllByRole("button").map((b) => b.textContent)
    ).toEqual(["All", "Server", "Clients", "Memory"]);
    fireEvent.click(within(sections).getByRole("button", { name: "Memory" }));
    expect(infoRows()).toEqual([["Memory", "used_memory_human", "1.5M"]]);
    expect(
      within(sections).getByRole("button", { name: "Memory" })
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(screen.getByLabelText("Filter INFO keys and values"), {
      target: { value: "nothing-like-this" },
    });
    expect(within(panel).getByText(/Nothing in INFO matches/)).toBeInTheDocument();
  });

  it("shows the cluster view for a Redis Cluster", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue({
      address: "",
      info: redisInfo,
      raw_info: "cluster_state:ok\r\ncluster_known_nodes:6",
      cluster: true,
      raw_cluster_nodes: "abc 127.0.0.1:7000 master",
      queue_locations: [{ queue: "default", keyslot: 42, nodes: ["n1", "n2"] }],
    });

    renderView(<RedisInfoView />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Redis cluster" })
    ).toBeInTheDocument();
    const locations = screen.getByRole("table", { name: "Queue locations" });
    expect(within(locations).getAllByRole("row")[1]).toHaveTextContent(
      "default42n1, n2"
    );
    expect(
      within(screen.getByRole("region", { name: "CLUSTER NODES" })).getByText(
        "abc 127.0.0.1:7000 master"
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "CLUSTER INFO" })).toBeInTheDocument();
    // No sections in CLUSTER INFO, so no section column or bar.
    expect(infoRows()).toEqual([
      ["cluster_state", "ok"],
      ["cluster_known_nodes", "6"],
    ]);
    expect(
      screen.queryByRole("group", { name: "INFO section" })
    ).not.toBeInTheDocument();
    // The four panels are about one server.
    expect(screen.queryByRole("region", { name: "Memory" })).not.toBeInTheDocument();
  });

  // handler.go registers /api/redis_info only for *redis.Client and
  // *redis.ClusterClient. For any other connection type the request falls
  // through to the SPA fallback, which answers 200 with index.html.
  it("says so when the connection has no INFO (SPA fallback)", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(
      "<!doctype html><html></html>" as unknown as api.RedisInfoResponse
    );

    renderView(<RedisInfoView />);

    expect(
      await screen.findByText("Redis info not available")
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Memory" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the load error when redis_info fails before any data", async () => {
    vi.mocked(api.getRedisInfo).mockRejectedValue(httpError(500, "boom"));

    renderView(<RedisInfoView />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load Redis info"
    );
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
  });

  it("keeps the data on screen when a later poll fails", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(single);
    const client = renderView(<RedisInfoView />);
    await screen.findByRole("table", { name: "INFO" });

    vi.mocked(api.getRedisInfo).mockRejectedValue(httpError(500, "boom"));
    await act(() => client.refetchQueries());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Could not refresh: .*boom/
    );
    expect(fact("Memory", "Used")).toHaveTextContent("1.5M");
  });
});
