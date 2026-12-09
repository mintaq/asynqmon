import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithTheme } from "../../testing";
import { Page, PageHeader, Panel } from "./Panel";

describe("PageHeader", () => {
  it("is the page's one h1, with its subtitle and actions", () => {
    renderWithTheme(
      <Page>
        <PageHeader
          title="Queues"
          subtitle="Every queue on this Redis"
          actions={<button>Refresh</button>}
        />
      </Page>
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Queues"
    );
    expect(screen.getByText("Every queue on this Redis")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  });
});

describe("Panel", () => {
  it("is a region named by its title, with a count and actions", () => {
    renderWithTheme(
      <Panel title="Queues" count={5} actions={<button>Sort</button>}>
        <p>rows</p>
      </Panel>
    );
    const panel = screen.getByRole("region", { name: "Queues" });
    expect(within(panel).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Queues5"
    );
    expect(within(panel).getByRole("button", { name: "Sort" })).toBeVisible();
    expect(within(panel).getByText("rows")).toBeInTheDocument();
  });

  it("has no header without a title", () => {
    renderWithTheme(
      <Panel>
        <p>rows</p>
      </Panel>
    );
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("rows")).toBeInTheDocument();
  });
});
