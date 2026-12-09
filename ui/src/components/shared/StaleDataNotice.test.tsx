import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { AxiosError, AxiosResponse } from "axios";
import { renderWithTheme } from "../../testing";
import StaleDataNotice from "./StaleDataNotice";

function serverError(message: string): AxiosError<string> {
  return new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, null, {
    status: 500,
    statusText: "Internal Server Error",
    data: message,
  } as AxiosResponse<string>);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("StaleDataNotice", () => {
  it("shows nothing while the last poll succeeded", () => {
    renderWithTheme(<StaleDataNotice error={null} updatedAt={Date.now()} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the refresh failed and how old the data on screen is", () => {
    vi.useFakeTimers({ now: new Date("2026-12-09T10:00:12Z") });
    renderWithTheme(
      <StaleDataNotice
        error={serverError("redis is down")}
        updatedAt={Date.parse("2026-12-09T10:00:00Z")}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not refresh: redis is down · showing data from 12s ago"
    );
  });
});
