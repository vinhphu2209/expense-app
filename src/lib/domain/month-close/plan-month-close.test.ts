import { describe, expect, it } from "vitest";

import { sumVnd, toVnd } from "../money";
import {
  isReadyToClose,
  type MonthCloseInput,
  type OverspendPart,
  OverspendPartSchema,
  type OverspendPreset,
  planMonthClose,
  presetOf,
  presetParts,
} from ".";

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
  shortfall: toVnd(Math.max(-balance, 0)),
  pourPct,
  targetAmount: target === null ? null : toVnd(target),
});
const close = (input: Partial<MonthCloseInput>) =>
  planMonthClose({
    regular: regular([1_000, 0]),
    funds: [fund("a", 500, 60), fund("b", 100, 40)],
    carriedIn: toVnd(0),
    surplus: "keep_pouring",
    shortfall: "by_percentage",
    overspend: [],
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

describe("planMonthClose: funds below zero", () => {
  const refill = (funds: MonthCloseInput["funds"], input: Partial<MonthCloseInput> = {}) =>
    close({ funds, shortfall: "refill_first", ...input });

  it("pours by percentage only, by default", () => {
    expect(changes(close({ funds: [fund("a", 500, 90), fund("b", -300, 10)] }))).toEqual([
      900, 100,
    ]);
  });

  it("refills first and pours the rest by percentage", () => {
    const plan = refill([fund("a", 500, 90), fund("b", -300, 10)]);
    expect(changes(plan)).toEqual([630, 370]);
    expect(plan.funds.map((f) => f.after)).toEqual([1_130, 70]);
    expect(plan.unassigned).toBe(0);
  });

  it("refills a fund without a pour percentage", () => {
    expect(changes(refill([fund("a", 0, 100), fund("b", -300, 0)]))).toEqual([700, 300]);
  });

  it("changes nothing when no fund is below zero", () => {
    const funds = [fund("a", 500, 60), fund("b", 0, 40)];
    expect(refill(funds)).toEqual(close({ funds }));
  });

  it("divides a surplus that is too small by how far each fund is below zero", () => {
    const plan = refill([fund("a", 500, 80), fund("b", -3_000, 0), fund("c", -1_000, 20)]);
    expect(changes(plan)).toEqual([0, 750, 250]);
    expect(plan.unassigned).toBe(0);
  });

  it("pours nothing more when the surplus is exactly the shortfall", () => {
    const plan = refill([fund("a", 500, 80), fund("b", -600, 10), fund("c", -400, 10)]);
    expect(plan.funds.map((f) => f.after)).toEqual([500, 0, 0]);
  });

  it("adds up to the surplus in whole đồng", () => {
    const funds = [fund("a", -333, 33.33), fund("b", -334, 33.33), fund("c", -1, 33.34)];
    for (const surplus of ["keep_pouring", "redistribute"] as const) {
      for (const net of [1, 2, 667, 668, 669, 1_000_001]) {
        const plan = refill(funds, { regular: regular([net, 0]), surplus });
        expect(sumVnd(changes(plan)) + plan.unassigned).toBe(net);
      }
    }
  });

  it("with redistribute, fills a refilled fund up to its target and no further", () => {
    const funds = [fund("a", 500, 50, 600), fund("b", -300, 50, 100)];
    const plan = refill(funds, { surplus: "redistribute" });
    expect(plan.funds.map((f) => f.after)).toEqual([600, 100]);
    expect(plan.unassigned).toBe(500);
  });

  it("leaves the part that a repayment plan pays back", () => {
    const paidBack = { ...fund("b", -300, 0), shortfall: toVnd(0) };
    const partly = { ...fund("c", -300, 0), shortfall: toVnd(100) };
    expect(changes(refill([fund("a", 0, 100), paidBack, partly]))).toEqual([900, 0, 100]);
  });

  it("does not matter when there is overspending", () => {
    const funds = [fund("a", 500, 60), fund("b", -100, 40)];
    const overspend = [{ kind: "fund", fundId: "a", amount: toVnd(200) }] as const;
    const input = { regular: overspent, funds, overspend };
    expect(refill(funds, input)).toEqual(close(input));
  });
});

describe("planMonthClose: overspend", () => {
  const cover = (...overspend: OverspendPart[]) => close({ regular: overspent, overspend });

  it("moves nothing and reports the whole gap without parts", () => {
    const plan = cover();
    expect(changes(plan)).toEqual([0, 0]);
    expect(plan).toMatchObject({ net: -200, uncovered: 200, carriedOut: 0 });
    expect(isReadyToClose(plan)).toBe(false);
  });

  it("combines every way to cover, exactly", () => {
    const plan = cover(
      { kind: "fund", fundId: "a", amount: toVnd(50) },
      { kind: "loan", fundId: "a", amount: toVnd(70), payerId: "r0", monthly: toVnd(30) },
      { kind: "budget", envelopeId: "r0", amount: toVnd(40) },
      { kind: "budget", envelopeId: "r0", amount: toVnd(10) },
      { kind: "next_month", amount: toVnd(30) },
    );
    expect(plan.funds[0]).toMatchObject({ before: 500, change: -120, after: 380 });
    expect(plan).toMatchObject({
      uncovered: 0,
      carriedOut: 30,
      cuts: [{ envelopeId: "r0", amount: 50 }],
      loans: [{ fundId: "a", amount: 70, payerId: "r0", monthly: 30 }],
    });
    expect(isReadyToClose(plan)).toBe(true);
  });

  it("is not ready while the parts cover too little or too much", () => {
    expect(cover({ kind: "next_month", amount: toVnd(199) }).uncovered).toBe(1);
    const tooMuch = cover({ kind: "next_month", amount: toVnd(201) });
    expect(tooMuch.uncovered).toBe(-1);
    expect(isReadyToClose(tooMuch)).toBe(false);
  });

  it("is not ready when a fund gives more than it has, over all its parts", () => {
    const plan = cover(
      { kind: "fund", fundId: "b", amount: toVnd(60) },
      { kind: "loan", fundId: "b", amount: toVnd(60), payerId: "r0", monthly: toVnd(60) },
      { kind: "next_month", amount: toVnd(80) },
    );
    expect(plan).toMatchObject({ uncovered: 0 });
    expect(plan.funds[1]?.after).toBe(-20);
    expect(isReadyToClose(plan)).toBe(false);
  });

  it("does not count a part for a fund that does not exist", () => {
    expect(cover({ kind: "fund", fundId: "x", amount: toVnd(200) }).uncovered).toBe(200);
  });

  it("may close while another fund is below zero", () => {
    const funds = [fund("a", 500, 60), fund("b", -100, 40)];
    const overspend = [{ kind: "fund", fundId: "a", amount: toVnd(200) }] as const;
    expect(isReadyToClose(close({ regular: overspent, funds, overspend }))).toBe(true);
  });

  it("ignores the parts when there is a surplus", () => {
    const plan = close({ overspend: [{ kind: "next_month", amount: toVnd(5) }] });
    expect(plan).toMatchObject({ net: 1_000, uncovered: 0, carriedOut: 0 });
    expect(changes(plan)).toEqual([600, 400]);
  });

  it("never creates or loses money", () => {
    const plan = cover(
      { kind: "fund", fundId: "a", amount: toVnd(33) },
      { kind: "budget", envelopeId: "r1", amount: toVnd(44) },
      { kind: "next_month", amount: toVnd(55) },
    );
    const cuts = sumVnd(plan.cuts.map((cut) => cut.amount));
    expect(sumVnd(changes(plan)) - plan.uncovered - plan.carriedOut - cuts).toBe(plan.net);
  });
});

describe("presets", () => {
  const funds = [fund("a", 500, 50), fund("b", 30, 50), fund("c", -50, 50)];
  const missing = toVnd(200);

  it("split_funds takes by percentage and lets other funds cover a short one", () => {
    expect(presetParts({ kind: "split_funds" }, missing, funds)).toEqual([
      { kind: "fund", fundId: "a", amount: 170 },
      { kind: "fund", fundId: "b", amount: 30 },
    ]);
  });

  it("one_fund never takes more than the fund has", () => {
    expect(presetParts({ kind: "one_fund", fundId: "b" }, missing, funds)).toEqual([
      { kind: "fund", fundId: "b", amount: 30 },
    ]);
    expect(presetParts({ kind: "one_fund", fundId: "c" }, missing, funds)).toEqual([]);
  });

  it("recognises what a preset filled in, so that it is remembered", () => {
    const presets: OverspendPreset[] = [
      { kind: "one_fund", fundId: "a" },
      { kind: "split_funds" },
      { kind: "next_month" },
    ];
    for (const preset of presets) {
      const parts = presetParts(preset, missing, funds);
      expect(presetOf(preset.kind, parts, missing, funds)).toEqual(preset);
    }
  });

  it("remembers the choice of the user when one fund takes the whole split", () => {
    const only = [fund("a", 500, 50), fund("b", 0, 50)];
    const parts = presetParts({ kind: "split_funds" }, missing, only);
    expect(parts).toHaveLength(1);
    expect(presetOf("split_funds", parts, missing, only)).toEqual({ kind: "split_funds" });
    expect(presetOf("one_fund", parts, missing, only)).toEqual({ kind: "one_fund", fundId: "a" });
  });

  it("does not remember a combination, a loan or changed amounts", () => {
    const loan = { kind: "loan", fundId: "a", amount: missing, payerId: "r0", monthly: missing };
    expect(presetOf("one_fund", [loan as OverspendPart], missing, funds)).toBeNull();
    const changed: OverspendPart[] = [
      { kind: "fund", fundId: "a", amount: toVnd(180) },
      { kind: "fund", fundId: "b", amount: toVnd(20) },
    ];
    expect(presetOf("split_funds", changed, missing, funds)).toBeNull();
    expect(presetOf("split_funds", [], missing, funds)).toBeNull();
    const next = presetParts({ kind: "next_month" }, missing, funds);
    expect(presetOf("combined", next, missing, funds)).toBeNull();
  });
});

describe("OverspendPartSchema", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const loan = { kind: "loan", fundId: id, payerId: other, amount: 100, monthly: 40 };

  it("refuses a fund that pays itself back and an installment above the loan", () => {
    expect(OverspendPartSchema.safeParse(loan).success).toBe(true);
    expect(OverspendPartSchema.safeParse({ ...loan, payerId: id }).success).toBe(false);
    expect(OverspendPartSchema.safeParse({ ...loan, monthly: 101 }).success).toBe(false);
    expect(OverspendPartSchema.safeParse({ kind: "next_month", amount: 0 }).success).toBe(false);
  });
});
