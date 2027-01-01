import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { assignedAmount, assignedPct, SaveBudgetSchema } from ".";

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

  it("rejects the same envelope twice", () => {
    const line = { envelopeId: A, pct: 10, overrideAmount: null };
    const budget = { month: "2026-12-01", income: 10_000_000 };
    expect(SaveBudgetSchema.safeParse({ ...budget, lines: [line] }).success).toBe(true);
    expect(SaveBudgetSchema.safeParse({ ...budget, lines: [line, line] }).success).toBe(false);
  });
});
