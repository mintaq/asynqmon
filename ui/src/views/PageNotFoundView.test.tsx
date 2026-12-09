import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import { SettingsProvider } from "../settings";
import { createAppTheme } from "../theme";
import * as api from "../api";
import PageNotFoundView from "./PageNotFoundView";

vi.mock("../api");

function renderView(ui: ReactNode, url: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("PageNotFoundView", () => {
  it("prints the path that doesn't exist", () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });

    renderView(<PageNotFoundView />, "/no-such-page");

    expect(
      screen.getByRole("heading", { name: "Page not found" })
    ).toBeInTheDocument();
    expect(screen.getByText("/no-such-page")).toBeInTheDocument();
  });

  it("links back to Queues and to every queue", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [{ queue: "default" }, { queue: "critical" }] as api.Queue[],
    });

    renderView(<PageNotFoundView />, "/queues/x/y/z");

    expect(screen.getByRole("link", { name: "Go to Queues" })).toHaveAttribute(
      "href",
      "/"
    );
    const jump = await screen.findByRole("navigation", {
      name: "Or jump to a queue",
    });
    const links = within(jump).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["default", "/queues/default"],
      ["critical", "/queues/critical"],
    ]);
  });

  it("offers no queue list when there are no queues", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });

    renderView(<PageNotFoundView />, "/nope");

    await vi.waitFor(() => expect(api.listQueues).toHaveBeenCalled());
    expect(
      screen.queryByRole("navigation", { name: "Or jump to a queue" })
    ).not.toBeInTheDocument();
  });
});
