import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotificationsProvider, useNotify } from "./notifications";

function Notifier({ message }: { message: string }) {
  const notify = useNotify();
  return <button onClick={() => notify(message)}>{`notify ${message}`}</button>;
}

function renderWithProvider() {
  return render(
    <NotificationsProvider>
      <Notifier message="Pending task deleted" />
      <Notifier message="All retry tasks are now pending" />
    </NotificationsProvider>
  );
}

describe("NotificationsProvider", () => {
  it("shows nothing until something notifies", () => {
    renderWithProvider();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the message a component passes to notify", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    expect(screen.getByRole("alert")).toHaveTextContent("Pending task deleted");
  });

  it("replaces the message shown with the newest one", () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    fireEvent.click(screen.getByText("notify All retry tasks are now pending"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "All retry tasks are now pending"
    );
  });

  it("hides the message when the close button is clicked", async () => {
    renderWithProvider();
    fireEvent.click(screen.getByText("notify Pending task deleted"));
    act(() => screen.getByRole("button", { name: "close" }).click());
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
