import { describe, expect, it } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { Queue } from "../../api";
import { renderWithTheme } from "../../testing";
import StateDistribution from "./StateDistribution";

function queue(overrides: Partial<Queue> = {}): Queue {
  return {
    queue: "default",
    paused: false,
    size: 0,
    groups: 0,
    latency_msec: 0,
    display_latency: "0s",
    memory_usage_bytes: 0,
    active: 0,
    pending: 0,
    aggregating: 0,
    scheduled: 0,
    retry: 0,
    archived: 0,
    completed: 0,
    processed: 0,
    failed: 0,
    timestamp: "2026-12-09T00:00:00Z",
    ...overrides,
  };
}

describe("StateDistribution", () => {
  it("links each non-empty state to its tab of the queue page", () => {
    renderWithTheme(
      <StateDistribution
        queue={queue({ queue: "critical", pending: 7, retry: 2 })}
      />
    );
    const bar = screen.getByRole("group", { name: "critical by state" });
    const links = within(bar).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("aria-label"))).toEqual([
      "Pending: 7 tasks",
      "Retry: 2 tasks",
    ]);
    expect(links[1]).toHaveAttribute("href", "/queues/critical?status=retry");
  });

  it("draws an empty queue as a bar with no links", () => {
    renderWithTheme(<StateDistribution queue={queue()} />);
    const bar = screen.getByRole("group", { name: "default by state" });
    expect(within(bar).queryAllByRole("link")).toHaveLength(0);
  });

  it("shows every count with its share on hover", async () => {
    renderWithTheme(
      <StateDistribution queue={queue({ pending: 3, completed: 1 })} />
    );
    fireEvent.mouseOver(screen.getByRole("link", { name: "Pending: 3 tasks" }));
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("Pending375%");
    expect(tip).toHaveTextContent("Completed125%");
    expect(tip).toHaveTextContent("Retry00%");
  });

  it("says a paused queue is paused", async () => {
    renderWithTheme(
      <StateDistribution queue={queue({ paused: true, pending: 1 })} />
    );
    fireEvent.mouseOver(screen.getByRole("link", { name: "Pending: 1 task" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Paused: nothing is processed"
    );
  });
});
