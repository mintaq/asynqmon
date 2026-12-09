import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import * as api from "../api";
import { renderView } from "../testing";
import PageNotFoundView from "./PageNotFoundView";

vi.mock("../api");


afterEach(() => {
  vi.resetAllMocks();
});

describe("PageNotFoundView", () => {
  it("prints the path that doesn't exist", () => {
    vi.mocked(api.listQueues).mockResolvedValue({ queues: [] });

    renderView(<PageNotFoundView />, { url: "/no-such-page" });

    expect(
      screen.getByRole("heading", { name: "Page not found" })
    ).toBeInTheDocument();
    expect(screen.getByText("/no-such-page")).toBeInTheDocument();
  });

  it("links back to Queues and to every queue", async () => {
    vi.mocked(api.listQueues).mockResolvedValue({
      queues: [{ queue: "default" }, { queue: "critical" }] as api.Queue[],
    });

    renderView(<PageNotFoundView />, { url: "/queues/x/y/z" });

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

    renderView(<PageNotFoundView />, { url: "/nope" });

    await vi.waitFor(() => expect(api.listQueues).toHaveBeenCalled());
    expect(
      screen.queryByRole("navigation", { name: "Or jump to a queue" })
    ).not.toBeInTheDocument();
  });
});
