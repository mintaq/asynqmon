import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import { renderWithTheme } from "../../testing";
import Message, { MessageRow } from "./Message";

describe("Message", () => {
  it("says there is nothing to show, with a line of explanation", () => {
    renderWithTheme(
      <Message title="No queues yet" mark={<span data-testid="mark" />}>
        A queue appears here once a task is enqueued to it.
      </Message>
    );
    expect(screen.getByText("No queues yet")).toBeInTheDocument();
    expect(screen.getByTestId("mark")).toBeInTheDocument();
    expect(
      screen.getByText("A queue appears here once a task is enqueued to it.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces a load error", () => {
    renderWithTheme(<Message error>Could not load tasks: boom</Message>);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load tasks: boom"
    );
  });

  it("stands in for a table's rows, across every column", () => {
    renderWithTheme(
      <Table>
        <TableBody>
          <MessageRow colSpan={4} title="No servers running" />
        </TableBody>
      </Table>
    );
    expect(screen.getByRole("cell")).toHaveAttribute("colspan", "4");
    expect(screen.getByRole("cell")).toHaveTextContent("No servers running");
  });
});
