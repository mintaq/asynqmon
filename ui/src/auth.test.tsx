// The login flow, end to end inside the UI: the real api.ts and the real
// axios interceptor, against a fake server put in axios's adapter. Only the
// HTTP layer is fake, so these tests see what the Operator sees when the
// server answers 401.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { queryClient } from "./queryClient";
import { SettingsProvider } from "./settings";
import App from "./App";

// recharts draws nothing in jsdom; the dashboard's charts are not under test.
vi.mock("./components/QueueSizeChart", () => ({ default: () => null }));
vi.mock("./components/DailyStatsChart", () => ({ default: () => null }));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const USERNAME = "operator";
const PASSWORD = "s3cret";

// fakeServer answers like the Go handler with Credentials set: every /api
// route but login and logout needs the Session, which it keeps as a flag.
function fakeServer() {
  const server = {
    loggedIn: false,
    requests: [] as string[],
    adapter: async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
      const method = (config.method ?? "get").toUpperCase();
      const url = config.url ?? "";
      server.requests.push(`${method} ${url}`);
      const respond = (status: number, data: unknown): AxiosResponse => {
        const response = { status, statusText: "", data, headers: {}, config };
        if (status >= 400) {
          throw new AxiosError(
            `Request failed with status code ${status}`,
            AxiosError.ERR_BAD_REQUEST,
            config,
            null,
            response
          );
        }
        return response;
      };
      if (method === "POST" && url === "/api/login") {
        const { username, password } = JSON.parse(config.data);
        if (username !== USERNAME || password !== PASSWORD) {
          return respond(401, "invalid username or password\n");
        }
        server.loggedIn = true;
        return respond(200, "");
      }
      if (method === "POST" && url === "/api/logout") {
        server.loggedIn = false;
        return respond(200, "");
      }
      if (!server.loggedIn) return respond(401, "login required\n");
      if (url === "/api/queues") return respond(200, { queues: [] });
      if (url === "/api/servers") return respond(200, { servers: [] });
      return respond(200, {});
    },
  };
  return server;
}

let server: ReturnType<typeof fakeServer>;
const originalAdapter = axios.defaults.adapter;

function renderApp(url: string) {
  window.history.replaceState(null, "", url);
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </QueryClientProvider>
  );
}

async function logIn(username: string, password: string) {
  fireEvent.change(await screen.findByLabelText("Username"), {
    target: { value: username },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
}

beforeEach(() => {
  queryClient.clear();
  localStorage.clear();
  window.ROOT_PATH = "";
  window.READ_ONLY = false;
  window.PROMETHEUS_SERVER_ADDRESS = "";
  window.AUTH_ENABLED = true;
  server = fakeServer();
  axios.defaults.adapter = server.adapter;
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
});

describe("with auth on", () => {
  it("shows the login screen at the URL that got 401, and returns to that page after login", async () => {
    renderApp("/servers");

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/servers");
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();

    await logIn(USERNAME, PASSWORD);

    expect(await screen.findByRole("heading", { name: "Servers" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/servers");
    expect(screen.queryByRole("heading", { name: "Log in" })).not.toBeInTheDocument();
  });

  it("stops polling while the login screen shows", async () => {
    // Poll every second, so a poll would happen during the wait below.
    localStorage.setItem("asynqmon:state", JSON.stringify({ settings: { pollInterval: 1 } }));
    renderApp("/servers");
    await screen.findByRole("heading", { name: "Log in" });
    const sent = server.requests.length;

    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(server.requests.slice(sent)).toEqual([]);
  });

  it("says when the Credentials are wrong, and stays on the login screen", async () => {
    renderApp("/");
    await logIn(USERNAME, "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid username or password");
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(server.loggedIn).toBe(false);
  });

  it("logs out from the sidebar, back to the login screen", async () => {
    server.loggedIn = true;
    renderApp("/servers");
    await screen.findByRole("heading", { name: "Servers" });

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(server.loggedIn).toBe(false);
    expect(server.requests).toContain("POST /api/logout");
  });
});

describe("with auth off", () => {
  beforeEach(() => {
    window.AUTH_ENABLED = false;
  });

  it("has no Log out button", async () => {
    server.loggedIn = true;
    renderApp("/servers");
    await screen.findByRole("heading", { name: "Servers" });

    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();
  });

  // A 401 then comes from something in front of asynqmon (a proxy), and
  // this server has no login route to send Credentials to.
  it("does not show the login screen on a 401", async () => {
    renderApp("/servers");
    await waitFor(() => expect(server.requests).toContain("GET /api/servers"));
    await screen.findByRole("heading", { name: "Servers" });

    expect(screen.queryByRole("heading", { name: "Log in" })).not.toBeInTheDocument();
  });
});
