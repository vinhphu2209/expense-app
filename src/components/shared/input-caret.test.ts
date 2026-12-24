import { describe, expect, it } from "vitest";

import { caretPosition, digitsAfterCaret } from "./input-caret";

describe("input caret", () => {
  it.each([
    { typed: "1500.000", caret: 1, formatted: "1.500.000", expected: 2 },
    { typed: "15.000.000", caret: 2, formatted: "15.000.000", expected: 3 },
    { typed: "500.0001", caret: 8, formatted: "5.000.001", expected: 9 },
    { typed: "1.00.000", caret: 3, formatted: "100.000", expected: 2 },
    { typed: "", caret: 0, formatted: "", expected: 0 },
  ])("keeps the caret in place: $typed at $caret", ({ typed, caret, formatted, expected }) => {
    expect(caretPosition(formatted, digitsAfterCaret(typed, caret))).toBe(expected);
  });
});
