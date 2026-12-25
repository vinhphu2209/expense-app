import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import type { MonthKey } from "../time";
import { type Bill, type BillPayment, BillSchema, dueDayOf, listDueBills, sumUnpaid } from ".";

const month = (value: string) => value as MonthKey;

const bill = (values: Partial<Bill> = {}): Bill => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "Internet",
  accountId: "22222222-2222-4222-8222-222222222222",
  envelopeId: "33333333-3333-4333-8333-333333333333",
  toAccountId: null,
  expectedAmount: toVnd(200_000),
  dueDay: 10,
  firstMonth: month("2026-12-01"),
  lastMonth: null,
  ...values,
});

const payment = (paidMonth: string): BillPayment => ({
  transactionId: "44444444-4444-4444-8444-444444444444",
  billId: bill().id,
  month: month(paidMonth),
  amount: toVnd(210_000),
  occurredAt: "2026-12-09T05:00:00Z",
});

const summary = (due: ReturnType<typeof listDueBills>) =>
  due.map((item) => `${item.dueDay} ${item.status}`);

describe("dueDayOf", () => {
  it("uses the last day of a month that is too short", () => {
    expect(dueDayOf(month("2026-02-01"), 31)).toBe("2026-02-28");
    expect(dueDayOf(month("2028-02-01"), 30)).toBe("2028-02-29");
    expect(dueDayOf(month("2026-04-01"), 31)).toBe("2026-04-30");
    expect(dueDayOf(month("2026-12-01"), 5)).toBe("2026-12-05");
  });
});

describe("listDueBills", () => {
  it.each([
    ["2026-12-06", "upcoming"],
    ["2026-12-07", "soon"],
    ["2026-12-10", "soon"],
    ["2026-12-11", "overdue"],
  ])("on %s a bill due on the 10th is %s", (today, status) => {
    expect(summary(listDueBills([bill()], [], today))).toEqual([`2026-12-10 ${status}`]);
  });

  it("shows a paid bill of this month with its payment", () => {
    const [item] = listDueBills([bill()], [payment("2026-12-01")], "2026-12-20");
    expect(item).toMatchObject({ status: "paid", payment: { amount: 210_000 } });
  });

  it("keeps unpaid earlier months, across the year, and drops the paid ones", () => {
    const due = listDueBills(
      [bill({ firstMonth: month("2026-11-01") })],
      [payment("2026-12-01")],
      "2027-01-02",
    );
    expect(summary(due)).toEqual(["2026-11-10 overdue", "2027-01-10 upcoming"]);
  });

  it("starts at the first month and stops after the last one", () => {
    const loan = bill({ firstMonth: month("2026-12-01"), lastMonth: month("2027-01-01") });
    expect(listDueBills([loan], [], "2026-11-30")).toEqual([]);
    expect(summary(listDueBills([loan], [], "2027-03-01"))).toEqual([
      "2026-12-10 overdue",
      "2027-01-10 overdue",
    ]);
  });

  it("does not list more than twelve earlier months", () => {
    const old = bill({ firstMonth: month("2020-01-01") });
    const due = listDueBills([old], [], "2026-12-01");
    expect(due).toHaveLength(13);
    expect(due[0]?.month).toBe("2025-12-01");
  });

  it("lists a bill due early next month a week ahead, also after it was paid", () => {
    const rent = bill({ dueDay: 1 });
    const paid = [payment("2026-12-01")];
    expect(summary(listDueBills([rent], paid, "2026-12-24"))).toEqual(["2026-12-01 paid"]);
    expect(summary(listDueBills([rent], paid, "2026-12-25"))).toEqual([
      "2026-12-01 paid",
      "2027-01-01 upcoming",
    ]);
    expect(summary(listDueBills([rent], paid, "2026-12-31"))[1]).toBe("2027-01-01 soon");
    const both = [...paid, payment("2027-01-01")];
    expect(summary(listDueBills([rent], both, "2026-12-31"))[1]).toBe("2027-01-01 paid");
    const ending = bill({ dueDay: 1, lastMonth: month("2026-12-01") });
    expect(listDueBills([ending], paid, "2026-12-31")).toHaveLength(1);
  });

  it("sorts by due day", () => {
    const due = listDueBills([bill(), bill({ name: "Rent", dueDay: 5 })], [], "2026-12-01");
    expect(due.map((item) => item.bill.name)).toEqual(["Rent", "Internet"]);
  });
});

describe("sumUnpaid", () => {
  it("adds what is not paid and counts bills without an amount", () => {
    const other = { id: "55555555-5555-4555-8555-555555555555" };
    const due = listDueBills(
      [bill(), bill({ ...other, expectedAmount: null }), bill({ ...other, dueDay: 20 })],
      [payment("2026-12-01")],
      "2026-12-01",
    );
    expect(sumUnpaid(due)).toEqual({ total: 200_000, unknownCount: 1 });
  });
});

describe("BillSchema", () => {
  const isValid = (values: Partial<Bill>) => BillSchema.safeParse(bill(values)).success;

  it("needs exactly one of envelope and debt account", () => {
    const debt = "66666666-6666-4666-8666-666666666666";
    expect(isValid({})).toBe(true);
    expect(isValid({ envelopeId: null, toAccountId: debt })).toBe(true);
    expect(isValid({ toAccountId: debt })).toBe(false);
    expect(isValid({ envelopeId: null })).toBe(false);
  });

  it("rejects paying a debt from itself, a wrong day and an end before the start", () => {
    expect(isValid({ envelopeId: null, toAccountId: bill().accountId })).toBe(false);
    expect(isValid({ dueDay: 32 })).toBe(false);
    expect(isValid({ lastMonth: month("2026-11-01") })).toBe(false);
    expect(isValid({ lastMonth: month("2026-12-01") })).toBe(true);
  });
});
