import { describe, expect, it } from "vitest";

import type { Envelope } from "../envelopes";
import { toVnd } from "../money";
import type { EnvelopeMonth } from "../month-close";
import { summarizeMonth } from ".";

const id = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;

function envelope(n: number, isFund = false, isArchived = false): Envelope {
  return {
    id: id(n),
    groupId: id(9),
    groupName: "G",
    name: `E${n}`,
    isFund,
    targetAmount: null,
    pourPct: 0,
    icon: null,
    isArchived,
  };
}

/** `opening` is the old balance of a fund. */
function line(n: number, assigned: number, spent: number, moved = 0, opening = 0): EnvelopeMonth {
  return {
    envelopeId: id(n),
    pct: 0,
    assigned: toVnd(assigned),
    isOverride: false,
    spent: toVnd(spent),
    moved: toVnd(moved),
    available: toVnd(opening + assigned + moved - spent),
    planned: toVnd(0),
  };
}

const month = (income: number, lines: EnvelopeMonth[]) => ({ income: toVnd(income), lines });

describe("summarizeMonth", () => {
  it("lists spending from envelopes and funds, largest first, with shares", () => {
    const summary = summarizeMonth(
      month(10_000_000, [line(1, 3_000_000, 1_000_000), line(2, 0, 0), line(3, 0, 3_000_000)]),
      [envelope(1), envelope(2), envelope(3, true)],
    );
    expect(summary.spent).toBe(4_000_000);
    expect(summary.spending.map((s) => [s.envelope.name, s.spent, s.share])).toEqual([
      ["E3", 3_000_000, 75],
      ["E1", 1_000_000, 25],
    ]);
  });

  it("compares what was kept with what the budget planned to keep", () => {
    const summary = summarizeMonth(
      month(10_000_000, [line(1, 6_000_000, 5_500_000), line(2, 4_000_000, 0)]),
      [envelope(1), envelope(2, true)],
    );
    expect(summary.savings).toEqual({ kept: 4_500_000, planned: 4_000_000, pct: 45 });
  });

  it("counts spending from a fund as money that was not kept", () => {
    const summary = summarizeMonth(
      month(10_000_000, [line(1, 6_000_000, 6_000_000), line(2, 4_000_000, 1_000_000)]),
      [envelope(1), envelope(2, true)],
    );
    expect(summary.savings).toEqual({ kept: 3_000_000, planned: 4_000_000, pct: 30 });
    expect(summary.spentFromFunds).toBe(1_000_000);
  });

  it("keeps a negative result when more was spent than earned", () => {
    const summary = summarizeMonth(month(1_000_000, [line(1, 1_000_000, 1_500_000)]), [
      envelope(1),
    ]);
    expect(summary.savings).toEqual({ kept: -500_000, planned: 0, pct: -50 });
  });

  it("says nothing about savings without an income", () => {
    const summary = summarizeMonth(month(0, [line(1, 0, 45_000)]), [envelope(1)]);
    expect(summary.savings).toBeNull();
    expect(summary.spent).toBe(45_000);
  });

  it("plans a negative result when the budget is larger than the income", () => {
    const summary = summarizeMonth(month(5_000_000, [line(1, 6_000_000, 4_000_000)]), [
      envelope(1),
    ]);
    expect(summary.savings).toEqual({ kept: 1_000_000, planned: -1_000_000, pct: 20 });
  });

  it("lists regular envelopes over budget, largest excess first, also when covered", () => {
    const summary = summarizeMonth(
      month(10_000_000, [
        line(1, 1_000_000, 1_100_000),
        line(2, 1_000_000, 1_500_000, 500_000),
        line(3, 1_000_000, 1_000_000),
      ]),
      [envelope(1), envelope(2), envelope(3)],
    );
    expect(summary.overBudget.map((o) => [o.envelope.name, o.over])).toEqual([
      ["E2", 500_000],
      ["E1", 100_000],
    ]);
  });

  it("measures overspending against a budget that was lowered", () => {
    const summary = summarizeMonth(
      month(10_000_000, [
        // Spent less than planned at first, but more than what the cut left.
        line(1, 1_000_000, 900_000, -500_000),
        line(2, 1_000_000, 1_200_000, -500_000),
        line(3, 1_000_000, 500_000, -500_000),
      ]),
      [envelope(1), envelope(2), envelope(3)],
    );
    expect(summary.overBudget.map((o) => [o.envelope.name, o.planned, o.over])).toEqual([
      ["E2", 500_000, 700_000],
      ["E1", 500_000, 400_000],
    ]);
  });

  it("lists every regular envelope that is below zero", () => {
    const amounts = [-300_000, 0, 300_000];
    const lines = amounts.flatMap((moved) =>
      [0, 200_000, 500_000, 900_000].map((spent) => line(1, 500_000, spent, moved)),
    );
    for (const item of lines) {
      const { overBudget } = summarizeMonth(month(1_000_000, [item]), [envelope(1)]);
      if (item.available < 0) expect(overBudget).toHaveLength(1);
    }
  });

  it("does not call a fund over budget when it spends its balance", () => {
    const summary = summarizeMonth(month(1_000_000, [line(1, 100_000, 900_000, 0, 2_000_000)]), [
      envelope(1, true),
    ]);
    expect(summary.overBudget).toEqual([]);
    expect(summary.funds).toEqual([
      {
        envelope: envelope(1, true),
        assigned: 100_000,
        spent: 900_000,
        moved: 0,
        balance: 1_200_000,
        planned: 0,
      },
    ]);
  });

  it("leaves a contribution of an open month out of the balance", () => {
    const open = { ...line(1, 500_000, 200_000), planned: toVnd(500_000) };
    const used = { ...line(2, 500_000, 500_000), planned: toVnd(500_000) };
    const { funds } = summarizeMonth(month(1_000_000, [open, used]), [
      envelope(1, true),
      envelope(2, true),
    ]);
    expect(funds.map((fund) => [fund.balance, fund.planned])).toEqual([
      [0, 500_000],
      [0, 500_000],
    ]);
  });

  it("leaves out only funds that are empty and were not used", () => {
    const summary = summarizeMonth(
      month(1_000_000, [
        line(1, 0, 0, 0, 500_000),
        line(2, 0, 0, 0, -200_000),
        line(3, 300_000, 300_000),
        line(4, 0, 0),
      ]),
      [envelope(1, true), envelope(2, true), envelope(3, true), envelope(4, true)],
    );
    expect(summary.funds.map((fund) => fund.envelope.name)).toEqual(["E1", "E2", "E3"]);
  });

  it("counts archived envelopes that were used in the month", () => {
    const summary = summarizeMonth(month(1_000_000, [line(1, 0, 200_000)]), [
      envelope(1, false, true),
    ]);
    expect(summary.spent).toBe(200_000);
    expect(summary.overBudget).toHaveLength(1);
  });
});
