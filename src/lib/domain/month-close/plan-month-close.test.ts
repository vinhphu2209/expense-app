import { describe, expect, it } from "vitest";

import { sumVnd, toVnd } from "../money";
import { type MonthCloseInput, planMonthClose } from ".";

const regular = (...lines: [assigned: number, spent: number][]) =>
  lines.map(([assigned, spent], i) => ({
    envelopeId: `r${i}`,
    assigned: toVnd(assigned),
    spent: toVnd(spent),
  }));
const fund = (
  envelopeId: string,
  balance: number,
  pourPct: number,
  target: number | null = null,
) => ({
  envelopeId,
  balance: toVnd(balance),
  pourPct,
  targetAmount: target === null ? null : toVnd(target),
});
const close = (input: Partial<MonthCloseInput>) =>
  planMonthClose({
    regular: regular([1_000, 0]),
    funds: [fund("a", 500, 60), fund("b", 100, 40)],
    carriedIn: toVnd(0),
    surplus: "keep_pouring",
    overspend: { kind: "leave" },
    ...input,
  });
const changes = (plan: ReturnType<typeof planMonthClose>) => plan.funds.map((f) => f.change);
const overspent = regular([1_000, 1_300], [500, 400]); // net −200

describe("planMonthClose: surplus", () => {
  it("offsets overspent envelopes with underspent ones before pouring", () => {
    const plan = close({ regular: regular([1_000, 200], [500, 800]) });
    expect(plan.net).toBe(500);
    expect(changes(plan)).toEqual([300, 200]);
    expect(plan.funds.map((f) => f.after)).toEqual([800, 300]);
  });

  it("pours exactly the surplus even when percentages do not divide evenly", () => {
    const funds = [fund("a", 0, 33.33), fund("b", 0, 33.33), fund("c", 0, 33.34)];
    const plan = close({ regular: regular([1_000_001, 0]), funds });
    expect(sumVnd(changes(plan))).toBe(1_000_001);
  });

  it("moves nothing when the month ends at exactly zero", () => {
    const plan = close({ regular: regular([1_000, 1_000]) });
    expect(plan).toMatchObject({ net: 0, unassigned: 0, uncovered: 0, carriedOut: 0 });
    expect(changes(plan)).toEqual([0, 0]);
  });

  it("subtracts the overspend carried in from last month", () => {
    expect(changes(close({ carriedIn: toVnd(400) }))).toEqual([360, 240]);
    expect(close({ carriedIn: toVnd(1_200) }).net).toBe(-200);
  });

  it("keeps pouring past the target by default", () => {
    expect(changes(close({ funds: [fund("a", 500, 60, 500), fund("b", 100, 40)] }))).toEqual([
      600, 400,
    ]);
  });

  it("redistributes what a fund does not need to reach its target", () => {
    const funds = [fund("a", 500, 60, 600), fund("b", 100, 40), fund("c", 900, 0)];
    expect(changes(close({ funds, surplus: "redistribute" }))).toEqual([100, 900, 0]);
  });

  it("leaves the rest unassigned when every fund is full", () => {
    const funds = [fund("a", 500, 60, 600), fund("b", 700, 40, 600)];
    const plan = close({ funds, surplus: "redistribute" });
    expect(changes(plan)).toEqual([100, 0]);
    expect(plan.unassigned).toBe(900);
  });

  it("fills a fund with a negative balance up to its target", () => {
    const funds = [fund("a", -300, 50, 100), fund("b", 0, 50)];
    expect(changes(close({ funds, surplus: "redistribute" }))).toEqual([400, 600]);
  });
});

describe("planMonthClose: overspend", () => {
  it("leave: moves nothing and reports the gap", () => {
    const plan = close({ regular: overspent });
    expect(changes(plan)).toEqual([0, 0]);
    expect(plan).toMatchObject({ net: -200, uncovered: 200, carriedOut: 0 });
  });

  it("next_month: carries the whole amount", () => {
    const plan = close({ regular: overspent, overspend: { kind: "next_month" } });
    expect(changes(plan)).toEqual([0, 0]);
    expect(plan).toMatchObject({ uncovered: 0, carriedOut: 200 });
  });

  it("one_fund: takes from the chosen fund, even one without a pour percentage", () => {
    const funds = [fund("a", 500, 100), fund("b", 300, 0)];
    const plan = close({ regular: overspent, funds, overspend: { kind: "one_fund", fundId: "b" } });
    expect(changes(plan)).toEqual([0, -200]);
    expect(plan.uncovered).toBe(0);
  });

  it("one_fund: never takes more than the fund has", () => {
    const plan = close({ regular: overspent, overspend: { kind: "one_fund", fundId: "b" } });
    expect(changes(plan)).toEqual([0, -100]);
    expect(plan.funds[1]?.after).toBe(0);
    expect(plan.uncovered).toBe(100);
  });

  it("split_funds: takes by percentage and lets other funds cover a short one", () => {
    const funds = [fund("a", 500, 50), fund("b", 30, 50), fund("c", -50, 50)];
    const plan = close({ regular: overspent, funds, overspend: { kind: "split_funds" } });
    expect(changes(plan)).toEqual([-170, -30, 0]);
    expect(plan.uncovered).toBe(0);
  });

  it("never creates or loses money, whatever the option", () => {
    const options = [
      { kind: "leave" },
      { kind: "next_month" },
      { kind: "split_funds" },
      { kind: "one_fund", fundId: "a" },
    ] as const;
    for (const overspend of options) {
      const plan = close({ regular: overspent, overspend });
      const { net, uncovered, carriedOut, unassigned } = plan;
      expect(sumVnd(changes(plan)) + unassigned - uncovered - carriedOut).toBe(net);
    }
  });
});
