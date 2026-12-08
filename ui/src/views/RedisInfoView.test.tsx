import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { ThemeProvider } from "@mui/material/styles";
import { AxiosError, AxiosResponse } from "axios";
import settingsReducer from "../reducers/settingsReducer";
import { createAppTheme } from "../theme";
import * as api from "../api";
import RedisInfoView from "./RedisInfoView";

vi.mock("../api");

// Only the settings slice: the view must not read any other Redux state.
function renderView(ui: ReactNode) {
  const store = configureStore({
    reducer: combineReducers({ settings: settingsReducer }),
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Provider store={store}>
        <ThemeProvider theme={createAppTheme("light")}>{ui}</ThemeProvider>
      </Provider>
    </QueryClientProvider>
  );
}

function httpError(status: number): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    "ERR_BAD_RESPONSE",
    undefined,
    undefined,
    { status, data: "" } as AxiosResponse
  );
}

const redisInfo = {
  redis_version: "7.2.4",
  uptime_in_days: "3",
  used_memory_human: "1.5M",
  used_memory_peak_human: "2M",
  mem_fragmentation_ratio: "1.1",
  connected_clients: "4",
  connected_slaves: "0",
  rdb_last_save_time: "1765180000",
  rdb_changes_since_last_save: "12",
} as api.RedisInfo;

const errorAlertText = /Could not retrieve redis live data/;

afterEach(() => {
  vi.resetAllMocks();
});

describe("RedisInfoView", () => {
  it("shows the INFO of a single Redis server", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue({
      address: "localhost:6379",
      info: redisInfo,
      raw_info: "# Server\nredis_version:7.2.4",
      cluster: false,
      raw_cluster_nodes: "",
      queue_locations: null,
    });

    renderView(<RedisInfoView />);

    expect(
      await screen.findByText("Connected to: localhost:6379")
    ).toBeInTheDocument();
    expect(screen.getByText("7.2.4")).toBeInTheDocument();
    expect(screen.getByText("Used Memory")).toBeInTheDocument();
  });

  it("shows the cluster view for a Redis Cluster", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue({
      address: "",
      info: redisInfo,
      raw_info: "cluster_state:ok",
      cluster: true,
      raw_cluster_nodes: "abc 127.0.0.1:7000 master",
      queue_locations: [{ queue: "default", keyslot: 42, nodes: ["n1"] }],
    });

    renderView(<RedisInfoView />);

    expect(await screen.findByText("Redis Cluster Info")).toBeInTheDocument();
    expect(screen.getByText("Queue Location in Cluster")).toBeInTheDocument();
    expect(screen.queryByText(/Connected to:/)).not.toBeInTheDocument();
    expect(screen.queryByText("Used Memory")).not.toBeInTheDocument();
  });

  // handler.go registers /api/redis_info only for *redis.Client and
  // *redis.ClusterClient. For any other connection type the request falls
  // through to the SPA fallback, which answers 200 with index.html.
  it("renders without data when redis_info is not registered (SPA fallback)", async () => {
    vi.mocked(api.getRedisInfo).mockResolvedValue(
      "<!doctype html><html></html>" as unknown as api.RedisInfoResponse
    );

    renderView(<RedisInfoView />);

    expect(await screen.findByText("Redis Info")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(api.getRedisInfo).toHaveBeenCalledTimes(1)
    );
    expect(screen.queryByText(errorAlertText)).not.toBeInTheDocument();
    expect(screen.queryByText("Used Memory")).not.toBeInTheDocument();
    expect(screen.queryByText(/Command Output/)).not.toBeInTheDocument();
  });

  it("shows the error alert when redis_info answers 404", async () => {
    vi.mocked(api.getRedisInfo).mockRejectedValue(httpError(404));

    renderView(<RedisInfoView />);

    expect(await screen.findByText(errorAlertText)).toBeInTheDocument();
  });
});
