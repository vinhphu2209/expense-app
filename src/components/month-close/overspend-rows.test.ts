import { describe, expect, it } from "vitest";

import { type OverspendPart, toVnd } from "@/lib/domain";

import {
  areRowsValid,
  fillUp,
  leftToCover,
  limitOf,
  partOf,
  type PartRow,
  rowOf,
} from "./overspend-rows";

const FUND = "11111111-1111-4111-8111-111111111111";
const SHOPPING = "22222222-2222-4222-8222-222222222222";
const limits = {
  balances: new Map([[FUND, toVnd(500)]]),
  budgets: new Map([[SHOPPING, toVnd(300)]]),
};
const row = (key: string, changes: Partial<PartRow>): PartRow => ({
  key,
  kind: "fund",
  fundId: "",
  envelopeId: "",
  amount: null,
  monthly: null,
  ...changes,
});
const fund = (key: string, amount: number | null) =>
  row(key, { fundId: FUND, amount: amount === null ? null : toVnd(amount) });
const loan = (key: string, amount: number, monthly: number) =>
  row(key, {
    kind: "loan",
    fundId: FUND,
    envelopeId: SHOPPING,
    amount: toVnd(amount),
    monthly: toVnd(monthly),
  });
const budget = (key: string, amount: number | null) =>
  row(key, {
    kind: "budget",
    envelopeId: SHOPPING,
    amount: amount === null ? null : toVnd(amount),
  });

describe("rows of the overspend form", () => {
  it("keeps every kind of part unchanged through a row", () => {
    const parts: OverspendPart[] = [
      { kind: "fund", fundId: FUND, amount: toVnd(1) },
      { kind: "loan", fundId: FUND, amount: toVnd(9), payerId: SHOPPING, monthly: toVnd(3) },
      { kind: "budget", envelopeId: SHOPPING, amount: toVnd(2) },
      { kind: "next_month", amount: toVnd(4) },
    ];
    expect(parts.map((part) => partOf(rowOf(part, "k")))).toEqual(parts);
  });

  it("is no part while something is missing", () => {
    expect(partOf(fund("a", null))).toBeNull();
    expect(partOf(row("a", { amount: toVnd(1) }))).toBeNull();
    expect(partOf(loan("a", 100, 101))).toBeNull();
  });

  it("counts what is left to cover", () => {
    expect(leftToCover(toVnd(900), [fund("a", 500), budget("b", null)])).toBe(400);
    expect(leftToCover(toVnd(400), [fund("a", 500)])).toBe(-100);
  });

  it("limits a fund to its balance over all rows", () => {
    const rows = [fund("a", 100), loan("b", 150, 50)];
    expect(limitOf(rows[0]!, rows, limits)).toBe(350);
    expect(limitOf(rows[1]!, rows, limits)).toBe(400);
  });

  it("limits a budget to what is left after the first installment", () => {
    const rows = [budget("a", null), loan("b", 400, 120)];
    expect(limitOf(rows[0]!, rows, limits)).toBe(180);
    const small = [budget("a", null), loan("b", 50, 120)];
    expect(limitOf(small[0]!, small, limits)).toBe(250);
  });

  it("is valid only when every row is complete and within its limit", () => {
    expect(areRowsValid([fund("a", 350), loan("b", 150, 50), budget("c", 250)], limits)).toBe(true);
    expect(areRowsValid([fund("a", 351), loan("b", 150, 50)], limits)).toBe(false);
    expect(areRowsValid([loan("b", 150, 50), budget("c", 251)], limits)).toBe(false);
    expect(areRowsValid([fund("a", 1), budget("c", null)], limits)).toBe(false);
  });

  it("fills up to the missing amount or the limit", () => {
    const rows = [fund("a", null), budget("b", 100)];
    expect(fillUp(rows[0]!, rows, toVnd(350), limits)).toBe(250);
    expect(fillUp(rows[0]!, rows, toVnd(5_000), limits)).toBe(500);
    expect(fillUp(rows[0]!, rows, toVnd(100), limits)).toBeNull();
    const next = row("c", { kind: "next_month", amount: toVnd(7) });
    expect(fillUp(next, [...rows, next], toVnd(5_000), limits)).toBe(4_900);
  });
});
