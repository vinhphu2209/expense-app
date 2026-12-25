import { describe, expect, it } from "vitest";

import {
  addMonths,
  isCurrentOrNextMonth,
  localDayOf,
  localHourOf,
  monthKeyOf,
  MonthKeySchema,
  monthRange,
} from ".";

describe("months in Vietnam", () => {
  it("keeps 23:30 on the last day in the old month and midnight in the new one", () => {
    expect(monthKeyOf(new Date("2026-12-31T23:30:00+07:00"))).toBe("2026-12-01");
    expect(monthKeyOf(new Date("2027-01-01T00:00:00+07:00"))).toBe("2027-01-01");
    expect(localDayOf(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
    expect(localHourOf(new Date("2026-12-31T17:00:00Z"))).toBe(0);
  });

  it("returns bounds that touch the next month without overlapping", () => {
    const december = MonthKeySchema.parse("2026-12-01");
    expect(monthRange(december)).toEqual({
      from: "2026-11-30T17:00:00.000Z",
      to: "2026-12-31T17:00:00.000Z",
    });
    expect(monthRange(addMonths(december, 1)).from).toBe(monthRange(december).to);
  });

  it("moves across years in both directions", () => {
    expect(addMonths(MonthKeySchema.parse("2026-12-01"), 1)).toBe("2027-01-01");
    expect(addMonths(MonthKeySchema.parse("2026-01-01"), -1)).toBe("2025-12-01");
  });

  it("still accepts January when the page opened in December is used after midnight", () => {
    const january = MonthKeySchema.parse("2027-01-01");
    const before = new Date("2026-12-31T23:59:59+07:00");
    const after = new Date("2027-01-01T00:00:00+07:00");
    expect(isCurrentOrNextMonth(january, before)).toBe(true);
    expect(isCurrentOrNextMonth(january, after)).toBe(true);
    expect(isCurrentOrNextMonth(addMonths(january, 1), before)).toBe(false);
    expect(isCurrentOrNextMonth(addMonths(january, -1), after)).toBe(false);
  });

  it("rejects anything but the first day of a real month", () => {
    expect(MonthKeySchema.safeParse("2026-12-02").success).toBe(false);
    expect(MonthKeySchema.safeParse("2026-13-01").success).toBe(false);
  });
});
