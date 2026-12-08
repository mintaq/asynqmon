import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { AxiosError } from "axios";
import { SettingsProvider } from "../settings";
import { createAppTheme } from "../theme";
import * as api from "../api";
import SchedulersView from "./SchedulersView";

vi.mock("../api");

// No Redux Provider: the view must not read Redux at all.
function renderView(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>{ui}</ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

const entry: api.SchedulerEntry = {
  id: "entry1",
  spec: "@every 30s",
  task_type: "report:daily",
  task_payload: "{}",
  options: [],
  next_enqueue_at: new Date(Date.now() + 30_000).toISOString(),
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("SchedulersView", () => {
  it("lists the scheduler entries", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [entry] });

    renderView(<SchedulersView />);

    expect(await screen.findByText("report:daily")).toBeInTheDocument();
    expect(screen.getByText("@every 30s")).toBeInTheDocument();
  });

  it("shows the error alert when the entries can't be fetched", async () => {
    vi.mocked(api.listSchedulerEntries).mockRejectedValue(
      new AxiosError("Request failed with status code 500")
    );

    renderView(<SchedulersView />);

    expect(
      await screen.findByText(/Could not retrieve scheduler entries live data/)
    ).toBeInTheDocument();
  });

  it("shows an entry's enqueue history, newest first", async () => {
    vi.mocked(api.listSchedulerEntries).mockResolvedValue({ entries: [entry] });
    vi.mocked(api.listSchedulerEnqueueEvents).mockResolvedValue({
      events: [
        { task_id: "older", enqueued_at: "2026-12-08T10:00:00Z" },
        { task_id: "newer", enqueued_at: "2026-12-08T10:00:30Z" },
      ],
    });

    renderView(<SchedulersView />);
    fireEvent.click(await screen.findByLabelText("expand row"));

    const history = await screen.findByRole("table", {
      name: "scheduler enqueue events table",
    });
    await within(history).findByText("newer");
    const taskIds = within(history)
      .getAllByRole("row")
      .slice(1) // header
      .map((row) => within(row).getAllByRole("cell").at(-1)?.textContent);
    expect(taskIds).toEqual(["newer", "older"]);
    expect(api.listSchedulerEnqueueEvents).toHaveBeenCalledWith("entry1");
  });
});
