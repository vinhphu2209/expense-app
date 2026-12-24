import { describe, expect, it, vi } from "vitest";

import { toErrorCode } from "./errors";

vi.mock("server-only", () => ({}));

describe("toErrorCode", () => {
  it("passes on codes raised by database functions", () => {
    expect(toErrorCode({ code: "P0001", message: "month_changed" })).toBe("month_changed");
  });

  it("treats constraint and format errors as invalid input", () => {
    expect(toErrorCode({ code: "23514", message: "violates check constraint" })).toBe(
      "invalid_input",
    );
    expect(toErrorCode({ code: "22P02", message: "invalid input syntax" })).toBe("invalid_input");
  });

  it("logs only the code of an unknown error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(toErrorCode({ code: "XX000", message: "secret detail" })).toBe("unexpected");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret detail");
    log.mockRestore();
  });
});
