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

  it("recognizes a bill that is already paid for the month", () => {
    const message =
      'duplicate key value violates unique constraint "uq_transactions_user_id_bill_id_bill_month"';
    expect(toErrorCode({ code: "23505", message })).toBe("bill_already_paid");
  });

  it("copes with an answer that has no body and so no code", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const empty = { message: "" } as Parameters<typeof toErrorCode>[0];
    expect(toErrorCode(empty)).toBe("unexpected");
    log.mockRestore();
  });

  it("logs only the code of an unknown error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(toErrorCode({ code: "XX000", message: "secret detail" })).toBe("unexpected");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret detail");
    log.mockRestore();
  });
});
