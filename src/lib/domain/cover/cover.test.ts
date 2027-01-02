import { describe, expect, it } from "vitest";

import type { Envelope } from "../envelopes";
import { monthsToPay, toVnd } from "../money";
import { MonthKeySchema } from "../time";
import {
  CoverEnvelopeSchema,
  listCovers,
  listShortItems,
  listSources,
  monthsToRefill,
  mostFrom,
  nextBudget,
  nextBudgets,
  nextContributions,
  openDebt,
  type Repayment,
  RepaymentSchema,
  StartRepaymentSchema,
  UndoCoverSchema,
  unplannedShortfall,
} from ".";

const id = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;

function envelope(n: number, isFund: boolean, isArchived = false): Envelope {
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
const line = (n: number, available: number, assigned = 0, pct = 0) => ({
  envelopeId: id(n),
  pct,
  assigned: toVnd(assigned),
  isOverride: false,
  spent: toVnd(0),
  moved: toVnd(0),
  available: toVnd(available),
  planned: toVnd(0),
});

describe("items below zero", () => {
  const envelopes = [
    envelope(1, true),
    envelope(2, false),
    envelope(3, true),
    envelope(4, true, true),
  ];

  it("lists them in display order, archived ones included", () => {
    const items = listShortItems(
      [line(4, -5), line(2, -300_000), line(1, -10), line(3, 0)],
      envelopes,
    );
    expect(items.map((item) => [item.envelope.name, item.short])).toEqual([
      ["E1", 10],
      ["E2", 300_000],
      ["E4", 5],
    ]);
  });

  it("takes next month's contribution from its budget, else from the percentage", () => {
    const thisMonth = { income: toVnd(10_000_000), lines: [line(1, 0, 900_000, 5), line(2, 0, 7)] };
    // An override of this month is not copied to the next one.
    expect([...nextContributions(thisMonth, null).values()]).toEqual([500_000, 0]);
    const planned = { lines: [line(1, 0, 1_000_000)] };
    expect([...nextContributions(thisMonth, planned)]).toEqual([[id(1), 1_000_000]]);
  });

  it("counts the months to pay an amount, with a smaller last one", () => {
    expect(monthsToPay(toVnd(1_000_001), toVnd(500_000))).toBe(3);
    expect(monthsToPay(toVnd(1_000_000), toVnd(500_000))).toBe(2);
    expect(monthsToPay(toVnd(0), toVnd(500_000))).toBe(0);
    expect(monthsToPay(toVnd(1), toVnd(0))).toBeNull();
  });

  it("offers regular leftovers before funds, and nothing that is empty or archived", () => {
    const available = new Map([10, 0, 0, 30].map((amount, i) => [id(i + 1), toVnd(amount)]));
    const lines = [line(1, 500), line(2, 20), line(3, 40), line(4, 30)];
    const sources = listSources(lines, envelopes, available);
    expect(sources.map((s) => [s.envelope.name, s.available])).toEqual([
      ["E2", 20],
      ["E1", 10],
    ]);
  });

  it("fills only what is still missing", () => {
    expect(mostFrom(toVnd(500), toVnd(300), toVnd(100))).toBe(200);
    expect(mostFrom(toVnd(150), toVnd(300), toVnd(100))).toBe(150);
    expect(mostFrom(toVnd(150), toVnd(300), toVnd(400))).toBe(0);
  });
});

describe("covers of a month", () => {
  const move = (from: number, to: number, amount: number) => ({
    fromId: id(from),
    toId: id(to),
    amount: toVnd(amount),
  });

  it("adds up a pair, subtracts undone moves and drops empty pairs", () => {
    expect(
      listCovers([move(1, 2, 100), move(1, 2, 50), move(2, 1, 30), move(3, 2, 70), move(2, 3, 70)]),
    ).toEqual([move(1, 2, 120)]);
    expect(listCovers([move(1, 2, 10), move(2, 1, 40)])).toEqual([move(2, 1, 30)]);
  });
});

describe("CoverEnvelopeSchema", () => {
  const parse = (sources: { envelopeId: string; amount: number }[]) =>
    CoverEnvelopeSchema.safeParse({ month: "2026-12-01", envelopeId: id(1), short: 100, sources })
      .success;

  it("accepts sources up to the shortfall only", () => {
    expect(
      parse([
        { envelopeId: id(2), amount: 60 },
        { envelopeId: id(3), amount: 40 },
      ]),
    ).toBe(true);
    expect(parse([{ envelopeId: id(2), amount: 101 }])).toBe(false);
    expect(parse([])).toBe(false);
  });

  it("rejects the envelope itself and a source used twice", () => {
    expect(parse([{ envelopeId: id(1), amount: 1 }])).toBe(false);
    expect(
      parse([
        { envelopeId: id(2), amount: 1 },
        { envelopeId: id(2), amount: 1 },
      ]),
    ).toBe(false);
  });
});

describe("UndoCoverSchema", () => {
  it("needs a positive amount", () => {
    const undo = { month: "2026-12-01", fromId: id(1), toId: id(2) };
    expect(UndoCoverSchema.safeParse({ ...undo, amount: 1 }).success).toBe(true);
    expect(UndoCoverSchema.safeParse({ ...undo, amount: 0 }).success).toBe(false);
  });
});

describe("StartRepaymentSchema", () => {
  const plan = {
    id: id(9),
    month: "2026-12-01",
    payerId: id(1),
    fundId: id(2),
    coveredId: id(1),
    total: 100,
    monthly: 40,
  };

  it("accepts an envelope that pays its own cover back", () => {
    expect(StartRepaymentSchema.safeParse(plan).success).toBe(true);
    expect(StartRepaymentSchema.safeParse({ ...plan, coveredId: null }).success).toBe(true);
  });

  it("rejects an installment above the total and a fund that pays itself", () => {
    expect(StartRepaymentSchema.safeParse({ ...plan, monthly: 101 }).success).toBe(false);
    expect(StartRepaymentSchema.safeParse({ ...plan, payerId: id(2) }).success).toBe(false);
    expect(StartRepaymentSchema.safeParse({ ...plan, coveredId: id(2) }).success).toBe(false);
  });
});

describe("repayments", () => {
  const december = MonthKeySchema.parse("2026-12-01");
  const plan = (changes: object) =>
    RepaymentSchema.parse({
      id: id(9),
      payerId: id(2),
      fundId: id(1),
      coveredId: null,
      closedMonth: null,
      total: 100_000,
      monthly: 50_000,
      paid: 0,
      paidLater: 0,
      firstMonth: "2027-01-01",
      isStopped: false,
      ...changes,
    });
  const debt = { fundId: id(1), coveredId: null, owed: toVnd(250_000) };

  it("leaves only what no plan pays or has paid back", () => {
    expect(openDebt(debt, [], december)).toBe(250_000);
    expect(openDebt(debt, [plan({})], december)).toBe(0);
    const paid = { total: 250_000, paid: 250_000, paidLater: 250_000 };
    expect(openDebt(debt, [plan(paid)], december)).toBe(0);
    const stopped = plan({ paid: 80_000, paidLater: 50_000, isStopped: true });
    expect(openDebt(debt, [stopped], december)).toBe(200_000);
  });

  it("knows what goes beyond the plans of a fund below zero", () => {
    const beyond = (plans: ReturnType<typeof plan>[], balance = -250_000) =>
      unplannedShortfall(id(1), toVnd(balance), plans);
    expect(beyond([])).toBe(250_000);
    expect(beyond([], 0)).toBe(0);
    expect(beyond([], 100)).toBe(0);
    expect(beyond([plan({})])).toBe(150_000);
    expect(beyond([plan({ total: 300_000 })])).toBe(0);
    // Later months paid 50,000 before the plan was stopped.
    expect(beyond([plan({ paid: 80_000, paidLater: 50_000, isStopped: true })])).toBe(200_000);
    const others = [{ closedMonth: "2026-12-01" }, { coveredId: id(3) }, { fundId: id(4) }];
    expect(beyond(others.map(plan))).toBe(250_000);
  });

  it("does not mix covers of the same pair in different months", () => {
    const cover = { ...debt, coveredId: id(3) };
    const november = plan({ coveredId: id(3), firstMonth: "2026-12-01" });
    expect(openDebt(cover, [november], december)).toBe(250_000);
    expect(openDebt(cover, [plan({ coveredId: id(3) })], december)).toBe(0);
  });

  it("counts months with plans that end, start or take money out", () => {
    const zero = toVnd(0);
    expect(monthsToRefill(debt, toVnd(100_000), [])).toBe(3);
    expect(monthsToRefill(debt, zero, [])).toBeNull();
    // The plan ends after 100,000, so it never refills the fund alone.
    expect(monthsToRefill(debt, zero, [plan({})])).toBeNull();
    expect(monthsToRefill(debt, zero, [plan({ total: 250_000 })])).toBe(5);
    expect(monthsToRefill(debt, toVnd(100_000), [plan({ isStopped: true })])).toBe(3);
    const payer = plan({ payerId: id(1), fundId: id(3) });
    expect(monthsToRefill(debt, toVnd(100_000), [payer])).toBe(4);
  });

  it("does not count a loan of a month close as paying back a fund below zero", () => {
    const loan = plan({ closedMonth: "2026-12-01", total: 250_000 });
    expect(openDebt(debt, [loan], december)).toBe(250_000);
  });

  it("knows what every envelope has to spend next month", () => {
    const lines = [line(2, 0, 0, 50), line(3, 0, 0, 10)];
    const thisMonth = { month: december, income: toVnd(1_000_000), lines };
    const all = [envelope(1, true), envelope(2, false), envelope(3, false)];
    const next = (plans: Repayment[], envelopes = all) => [
      ...nextBudgets(thisMonth, null, plans, envelopes).values(),
    ];
    expect(next([plan({ monthly: 40_000 })])).toEqual([460_000, 100_000]);
    expect(next([plan({ paid: 90_000 })])).toEqual([490_000, 100_000]);
    // Nothing is taken for a plan that is over, starts later, or has an archived fund.
    expect(next([plan({ paid: 100_000, paidLater: 50_000 })])).toEqual([500_000, 100_000]);
    expect(next([plan({ firstMonth: "2027-02-01" })])).toEqual([500_000, 100_000]);
    expect(next([plan({})], [envelope(1, true, true), ...all.slice(1)])).toEqual([
      500_000, 100_000,
    ]);
    // A planned month has already paid the installment, as a movement.
    const planned = { lines: [{ ...line(2, 0, 500_000), moved: toVnd(-40_000) }] };
    expect([...nextBudgets(thisMonth, planned, [plan({})], all).values()]).toEqual([460_000]);
  });

  it("takes other installments off the payer's next budget", () => {
    const contributions = new Map([[id(2), toVnd(500_000)]]);
    const plans = [plan({ monthly: 40_000 }), plan({ paid: 90_000 }), plan({ isStopped: true })];
    expect(nextBudget(id(2), contributions, plans)).toBe(450_000);
    expect(nextBudget(id(3), contributions, plans)).toBe(0);
    // A stopped plan keeps the installment of a month that was planned ahead.
    const kept = plan({ paid: 50_000, paidLater: 50_000, isStopped: true });
    expect(nextBudget(id(2), contributions, [kept])).toBe(450_000);
    expect(monthsToRefill(debt, toVnd(100_000), [kept])).toBe(2);
  });
});
