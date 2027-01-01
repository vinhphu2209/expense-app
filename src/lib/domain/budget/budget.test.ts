import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { assignedAmount, assignedPct, SaveBudgetSchema, totalPct } from ".";

const A = "11111111-1111-4111-8111-111111111111";

describe("budget", () => {
  it("uses the income share unless there is an override, including an override of zero", () => {
    const income = toVnd(10_000_000);
    expect(assignedAmount(income, { pct: 15, overrideAmount: null })).toBe(1_500_000);
    expect(assignedAmount(income, { pct: 15, overrideAmount: toVnd(0) })).toBe(0);
  });

  it("takes the percentage from a typed amount when there is an income", () => {
    const income = toVnd(20_000_000);
    expect(assignedPct(income, { pct: 10, overrideAmount: null })).toBe(10);
    expect(assignedPct(income, { pct: 10, overrideAmount: toVnd(3_000_000) })).toBe(15);
    expect(assignedPct(income, { pct: 10, overrideAmount: toVnd(0) })).toBe(0);
    expect(assignedPct(toVnd(0), { pct: 10, overrideAmount: toVnd(3_000_000) })).toBe(10);
  });

  it("adds up the percentages, and says 100 when the amounts are exactly the income", () => {
    const income = toVnd(30_000_000);
    const typed = (amount: number) => ({ pct: 0, overrideAmount: toVnd(amount) });
    const byPct = { pct: 50, overrideAmount: null };
    // 12.35 and 87.66 after rounding.
    expect(totalPct(income, [typed(3_703_500), typed(26_296_500)])).toBe(100);
    expect(totalPct(income, [typed(3_000_000), byPct])).toBe(60);
    expect(totalPct(toVnd(0), [typed(3_000_000), byPct])).toBe(50);
  });

  it("limits the percentage of one envelope to 100, but not the total", () => {
    const line = { pct: 0, overrideAmount: toVnd(30_000_000) };
    expect(assignedPct(toVnd(20_000_000), line)).toBe(100);
    expect(totalPct(toVnd(20_000_000), [line])).toBe(150);
  });

  it("rejects the same envelope twice", () => {
    const line = { envelopeId: A, pct: 10, overrideAmount: null };
    const budget = { month: "2026-12-01", income: 10_000_000 };
    expect(SaveBudgetSchema.safeParse({ ...budget, lines: [line] }).success).toBe(true);
    expect(SaveBudgetSchema.safeParse({ ...budget, lines: [line, line] }).success).toBe(false);
  });
});
