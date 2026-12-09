import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithTheme } from "../../testing";
import { tokens } from "../../theme/tokens";
import ConfirmDialog from "./ConfirmDialog";
import Mono from "./Mono";

function renderDialog(props: Partial<Parameters<typeof ConfirmDialog>[0]>) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  renderWithTheme(
    <ConfirmDialog
      open
      title={
        <>
          Delete queue <Mono>critical</Mono>?
        </>
      }
      confirmLabel="Delete queue"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    >
      This can't be undone.
    </ConfirmDialog>
  );
  return { onConfirm, onCancel, dialog: screen.getByRole("dialog") };
}

describe("ConfirmDialog", () => {
  it("is named by its title and described by its body", () => {
    const { dialog } = renderDialog({ destructive: true });
    expect(dialog).toHaveAccessibleName("Delete queue critical?");
    expect(dialog).toHaveAccessibleDescription("This can't be undone.");
  });

  it("sets the queue or task name in the title in mono", () => {
    const { dialog } = renderDialog({ destructive: true });
    expect(within(dialog).getByText("critical")).toHaveStyle({
      fontFamily: tokens.typography.monoFontFamily,
    });
  });

  it("focuses Cancel when the action destroys, so Enter never does", () => {
    const { dialog } = renderDialog({ destructive: true });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("focuses the confirm button otherwise", () => {
    const { dialog } = renderDialog({ destructive: false });
    expect(
      within(dialog).getByRole("button", { name: "Delete queue" })
    ).toHaveFocus();
  });

  it("confirms or cancels", () => {
    const { dialog, onConfirm, onCancel } = renderDialog({ destructive: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete queue" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("cancels on Escape", () => {
    const { dialog, onCancel } = renderDialog({ destructive: true });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons while the action is pending", () => {
    const { dialog } = renderDialog({ destructive: true, pending: true });
    for (const button of within(dialog).getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
  });

  it("can be a notice with a single button", () => {
    const { dialog, onConfirm } = renderDialog({
      confirmLabel: "OK",
      cancelLabel: null,
    });
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(onConfirm).toHaveBeenCalled();
  });
});
