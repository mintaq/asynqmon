import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "../../testing";
import { tokens } from "../../theme/tokens";
import { StateChip, StateDot } from "./StateChip";

describe("StateChip", () => {
  it("names the state, with its count when given", () => {
    renderWithTheme(<StateChip state="retry" count={1234} />);
    const chip = screen.getByText("Retry").closest("[data-state]");
    expect(chip).toHaveAttribute("data-state", "retry");
    expect(chip).toHaveTextContent("Retry1,234");
  });

  it("is drawn in the state's chip colours for the mode", () => {
    renderWithTheme(<StateChip state="archived" />, { mode: "dark" });
    const tone = tokens.taskStates.dark.archived;
    expect(screen.getByText("Archived").closest("[data-state]")).toHaveStyle({
      color: tone.fg,
      backgroundColor: tone.bg,
      borderColor: tone.border,
    });
  });
});

describe("StateDot", () => {
  it("is a decorative dot in the state's solid colour", () => {
    const { container } = renderWithTheme(<StateDot state="pending" />);
    const dot = container.querySelector("[data-state=pending]");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(dot).toHaveStyle({
      backgroundColor: tokens.taskStates.light.pending.solid,
    });
  });
});
