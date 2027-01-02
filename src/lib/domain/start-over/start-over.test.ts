import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import type { EnvelopeMonth } from "../month-close";
import { resetFundChange, startOverIncome, StartOverSchema, usedThisMonth } from ".";

const ID = "11111111-1111-4111-8111-111111111111";

const line = (assigned: number, spent: number, moved = 0): EnvelopeMonth => ({
  envelopeId: ID,
  pct: 0,
  assigned: toVnd(assigned),
  isOverride: false,
  spent: toVnd(spent),
  moved: toVnd(moved),
  available: toVnd(assigned - spent + moved),
  planned: toVnd(0),
});
const amounts = (...values: number[]) => values.map((value) => ({ amount: toVnd(value) }));

describe("startOverIncome", () => {
  it("divides what is left after debts and funds", () => {
    const income = startOverIncome(
      {
        assets: amounts(9_000_000, 1_000_000),
        funds: amounts(3_000_000, 1_000_000),
        incoming: toVnd(0),
        debtNow: toVnd(1_000_000),
      },
      toVnd(500_000),
    );
    expect(income).toBe(5_500_000);
  });

  it("adds income that still has to arrive", () => {
    const input = { assets: amounts(0), funds: [], debtNow: toVnd(0) };
    expect(startOverIncome({ ...input, incoming: toVnd(8_000_000) }, toVnd(0))).toBe(8_000_000);
  });

  it("is below zero when funds and debts ask for more than there is", () => {
    const input = { assets: amounts(1_000_000), funds: amounts(700_000), incoming: toVnd(0) };
    expect(startOverIncome({ ...input, debtNow: toVnd(500_000) }, toVnd(0))).toBe(-200_000);
  });
});

describe("usedThisMonth", () => {
  it("counts spending but not the old budget", () => {
    expect(usedThisMonth([line(5_000_000, 200_000), line(0, 50_000)], toVnd(0))).toBe(250_000);
  });

  it("counts an installment paid to a fund, and not what a fund gave", () => {
    expect(usedThisMonth([line(0, 0, -300_000)], toVnd(0))).toBe(300_000);
    expect(usedThisMonth([line(0, 400_000, 400_000)], toVnd(0))).toBe(0);
  });

  it("counts overspending of the month before, which the close takes off again", () => {
    expect(usedThisMonth([line(0, 100_000)], toVnd(600_000))).toBe(700_000);
  });
});

describe("resetFundChange", () => {
  const change = (available: number, planned: number, saved: number) =>
    resetFundChange({ available: toVnd(available), planned: toVnd(planned) }, toVnd(saved));

  it("brings a fund below zero to the typed balance", () => {
    expect(change(-900_000, 0, 0)).toBe(900_000);
    expect(change(-900_000, 0, 2_000_000)).toBe(2_900_000);
  });

  it("gives back a planned contribution that refilled the fund", () => {
    // −900,000 before the plan of 1,000,000: afterwards nothing is saved and the whole plan is left.
    expect(change(100_000, 1_000_000, 0)).toBe(900_000);
  });

  it("changes nothing when the balance is right", () => {
    expect(change(2_500_000, 500_000, 2_000_000)).toBe(0);
  });

  it("can lower a balance", () => {
    expect(change(2_500_000, 500_000, 0)).toBe(-2_000_000);
  });
});

describe("StartOverSchema", () => {
  const input = {
    month: "2027-01-01",
    assets: [{ id: ID, amount: 1_000_000 }],
    debts: [{ id: ID, amount: 400_000 }],
    funds: [],
    incoming: 0,
    debtNow: 400_000,
    expectedIncome: 600_000,
  };

  it("accepts a debt that is paid in full or in part", () => {
    expect(StartOverSchema.safeParse(input).success).toBe(true);
    expect(StartOverSchema.safeParse({ ...input, debtNow: 100_000 }).success).toBe(true);
  });

  it("refuses to pay more than is owed, and amounts below zero", () => {
    expect(StartOverSchema.safeParse({ ...input, debtNow: 400_001 }).success).toBe(false);
    const assets = [{ id: ID, amount: -1 }];
    expect(StartOverSchema.safeParse({ ...input, assets }).success).toBe(false);
  });
});
