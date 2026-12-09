import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationsProvider, useNotify } from "./notifications";
import { renderWithTheme } from "./testing";

function Notifier({ message, error }: { message: string; error?: boolean }) {
  const notify = useNotify();
  return (
    <button onClick={() => notify(message, { error })}>
      {`notify ${message}`}
    </button>
  );
}

function renderWithProvider() {
  return renderWithTheme(
    <NotificationsProvider>
      <Notifier message="Pending task deleted" />
      <Notifier message="All retry tasks are now pending" />
      <Notifier message="Could not delete pending task: boom" error />
    </NotificationsProvider>
  );
}

// Lets time pass.
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

// Asserts that nothing is shown once the snackbar's exit transition, started
// by the time that passed before, has run.
function expectHidden() {
  wait(500);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("NotificationsProvider", () => {
  it("shows nothing until something notifies", () => {
    renderWithProvider();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a success as a status message", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Pending task deleted"
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("replaces the message shown with the newest one", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    fireEvent.click(screen.getByText("notify All retry tasks are now pending"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "All retry tasks are now pending"
    );
  });

  it("hides a success after 4 seconds", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    wait(3900);
    expect(screen.getByRole("status")).toBeInTheDocument();
    wait(100);
    expectHidden();
  });

  it("gives a newer message its own 4 seconds", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    wait(3000);
    fireEvent.click(screen.getByText("notify All retry tasks are now pending"));
    wait(3000);
    expect(screen.getByRole("status")).toHaveTextContent(
      "All retry tasks are now pending"
    );
  });

  it("keeps a success while the pointer is on it", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    fireEvent.mouseEnter(screen.getByRole("status"));
    wait(10000);
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByRole("status"));
    wait(4000);
    expectHidden();
  });

  it("keeps a success while it has focus", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    act(() => dismiss.focus());
    wait(10000);
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => dismiss.blur());
    wait(4000);
    expectHidden();
  });

  it("keeps an error as an alert until it is dismissed", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText(/^notify Could not delete/));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not delete pending task: boom"
    );
    wait(60000);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expectHidden();
  });

  it("keeps an error when the user clicks elsewhere", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText(/^notify Could not delete/));
    wait(100);
    fireEvent.click(document.body);
    wait(1000);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
