import { describe, expect, it } from "vitest";

import {
  type Account,
  type Envelope,
  MonthKeySchema,
  toVnd,
  type TransactionView,
  ZERO_VND,
} from "@/lib/domain";

import {
  buildUpdateFields,
  DEFAULT_TRANSACTION_FILTERS,
  filterTransactions,
  formatMonthLabel,
  formatVietnameseDay,
  groupEnvelopesForPicker,
  groupTransactionsByDay,
  hasActiveFilters,
  isPendingExpense,
  resolveEditTransferTarget,
  sumExpenseTransactions,
  transactionDayOf,
} from "./transactions-logic";

const ACC_MOMO = "11111111-1111-4111-8111-111111111111";
const ACC_CASH = "22222222-2222-4222-8222-222222222222";
const ACC_BNPL = "33333333-3333-4333-8333-333333333333";
const ENV_FOOD = "44444444-4444-4444-8444-444444444444";
const ENV_MISC = "55555555-5555-4555-8555-555555555555";
const GRP_LIVING = "66666666-6666-4666-8666-666666666666";

function makeTx(overrides: Partial<TransactionView> & { id: string }): TransactionView {
  return {
    type: "expense",
    amount: toVnd(50_000),
    accountId: ACC_MOMO,
    toAccountId: null,
    envelopeId: ENV_FOOD,
    note: null,
    occurredAt: "2026-12-24T12:00:00+07:00",
    isLocked: false,
    isSplit: false,
    ...overrides,
  };
}

function makeAccount(id: string, name: string): Account {
  return { id, name, type: "asset", isDefault: false, balance: ZERO_VND };
}

function makeEnvelope(id: string, name: string, isArchived = false): Envelope {
  return {
    id,
    groupId: GRP_LIVING,
    groupName: "Sinh hoạt",
    name,
    isFund: false,
    targetAmount: null,
    pourPct: 0,
    icon: "utensils",
    isArchived,
  };
}

describe("filterTransactions", () => {
  const sample: TransactionView[] = [
    makeTx({ id: "t1", type: "expense", accountId: ACC_MOMO, envelopeId: ENV_FOOD }),
    makeTx({
      id: "t2",
      type: "income",
      amount: toVnd(15_000_000),
      accountId: ACC_MOMO,
      envelopeId: null,
    }),
    makeTx({
      id: "t3",
      type: "transfer",
      amount: toVnd(500_000),
      accountId: ACC_MOMO,
      toAccountId: ACC_BNPL,
      envelopeId: null,
    }),
    makeTx({ id: "t4", type: "expense", accountId: ACC_CASH, envelopeId: ENV_MISC }),
  ];

  it("returns all items when no filter is active", () => {
    expect(hasActiveFilters(DEFAULT_TRANSACTION_FILTERS)).toBe(false);
    expect(filterTransactions(sample, DEFAULT_TRANSACTION_FILTERS)).toHaveLength(4);
  });

  it("filters by type", () => {
    const result = filterTransactions(sample, { ...DEFAULT_TRANSACTION_FILTERS, type: "transfer" });
    expect(result.map((item) => item.id)).toEqual(["t3"]);
  });

  it("filters by account including transfer destination accounts", () => {
    const result = filterTransactions(sample, {
      ...DEFAULT_TRANSACTION_FILTERS,
      accountId: ACC_BNPL,
    });
    expect(result.map((item) => item.id)).toEqual(["t3"]);
  });

  it("filters by envelope and combines multiple filters", () => {
    const filters = { type: "expense" as const, accountId: ACC_CASH, envelopeId: ENV_MISC };
    expect(hasActiveFilters(filters)).toBe(true);
    expect(filterTransactions(sample, filters).map((item) => item.id)).toEqual(["t4"]);
  });
});

describe("groupTransactionsByDay", () => {
  it("groups by Vietnam calendar day and sums expenses only", () => {
    const transactions: TransactionView[] = [
      // 2026-12-24T17:30:00Z is 2026-12-25 00:30 in Vietnam.
      makeTx({ id: "t1", amount: toVnd(30_000), occurredAt: "2026-12-24T17:30:00.000Z" }),
      makeTx({
        id: "t2",
        type: "income",
        amount: toVnd(10_000_000),
        envelopeId: null,
        occurredAt: "2026-12-24T10:00:00+07:00",
      }),
      makeTx({
        id: "t3",
        type: "transfer",
        amount: toVnd(500_000),
        toAccountId: ACC_CASH,
        envelopeId: null,
        occurredAt: "2026-12-24T09:00:00+07:00",
      }),
      makeTx({ id: "t4", amount: toVnd(45_000), occurredAt: "2026-12-24T08:00:00+07:00" }),
      makeTx({ id: "t5", amount: toVnd(25_000), occurredAt: "2026-12-24T07:00:00+07:00" }),
    ];

    const groups = groupTransactionsByDay(transactions);
    expect(groups.map((group) => [group.day, group.expenseTotal])).toEqual([
      ["2026-12-25", toVnd(30_000)],
      ["2026-12-24", toVnd(70_000)],
    ]);
    expect(sumExpenseTransactions(transactions)).toBe(toVnd(100_000));
  });

  it("leaves out an expense that still needs an envelope, like the budget", () => {
    const pending = makeTx({ id: "t2", amount: toVnd(45_000), envelopeId: null });
    expect(isPendingExpense(pending)).toBe(true);
    expect(sumExpenseTransactions([makeTx({ id: "t1" }), pending])).toBe(toVnd(50_000));
  });

  it("reports zero spending for a day that only has income or transfers", () => {
    const groups = groupTransactionsByDay([
      makeTx({
        id: "t1",
        type: "transfer",
        amount: toVnd(300_000),
        toAccountId: ACC_CASH,
        envelopeId: null,
        occurredAt: "2026-12-20T10:00:00+07:00",
      }),
    ]);
    expect(groups[0]?.expenseTotal).toBe(ZERO_VND);
  });
});

describe("Vietnamese date and month labels", () => {
  it("formats MonthKey into natural Vietnamese month label", () => {
    expect(formatMonthLabel(MonthKeySchema.parse("2026-01-01"))).toBe("Tháng 1, 2026");
    expect(formatMonthLabel(MonthKeySchema.parse("2026-12-01"))).toBe("Tháng 12, 2026");
  });

  it("formats calendar days with Vietnamese weekday names", () => {
    expect(transactionDayOf("2026-12-31T17:30:00.000Z")).toBe("2027-01-01");
    expect(formatVietnameseDay("2026-12-24")).toBe("Thứ 5, 24/12");
    expect(formatVietnameseDay("2026-12-27")).toBe("Chủ nhật, 27/12");
    expect(formatVietnameseDay("2026-12-28")).toBe("Thứ 2, 28/12");
  });
});

describe("picker and update helpers", () => {
  const envelopes = [makeEnvelope(ENV_FOOD, "Ăn uống"), makeEnvelope(ENV_MISC, "Khác", true)];
  const accounts = [makeAccount(ACC_MOMO, "MoMo"), makeAccount(ACC_CASH, "Tiền mặt")];

  it("hides archived envelopes in edit picker unless assigned to the transaction", () => {
    const withoutArchived = groupEnvelopesForPicker(envelopes, ENV_FOOD, false);
    expect(withoutArchived[0]?.envelopes.map((e) => e.id)).toEqual([ENV_FOOD]);

    const keepingCurrentArchived = groupEnvelopesForPicker(envelopes, ENV_MISC, false);
    expect(keepingCurrentArchived[0]?.envelopes.map((e) => e.id)).toEqual([ENV_FOOD, ENV_MISC]);

    const forFilter = groupEnvelopesForPicker(envelopes, null, true);
    expect(forFilter[0]?.envelopes.map((e) => e.id)).toEqual([ENV_FOOD, ENV_MISC]);
  });

  it("picks an alternate account for transfers", () => {
    expect(resolveEditTransferTarget(accounts, ACC_MOMO, null)).toBe(ACC_CASH);
    expect(resolveEditTransferTarget(accounts, ACC_MOMO, ACC_MOMO)).toBe(ACC_CASH);
  });

  it("preserves original occurredAt when the calendar day does not change", () => {
    const fields = buildUpdateFields({
      type: "expense",
      amountText: "65000",
      accountId: ACC_MOMO,
      toAccountId: null,
      envelopeId: ENV_FOOD,
      dateDay: "2026-12-24",
      originalOccurredAt: "2026-12-24T08:15:00+07:00",
      note: "  Phở bò ",
    });

    expect(fields).toEqual({
      type: "expense",
      amount: toVnd(65_000),
      accountId: ACC_MOMO,
      envelopeId: ENV_FOOD,
      occurredAt: "2026-12-24T01:15:00.000Z",
      note: "Phở bò",
    });
  });

  it("updates occurredAt to noon UTC+7 when the user picks a different day", () => {
    const fields = buildUpdateFields({
      type: "transfer",
      amountText: "500k",
      accountId: ACC_MOMO,
      toAccountId: ACC_CASH,
      envelopeId: ENV_FOOD,
      dateDay: "2026-12-22",
      originalOccurredAt: "2026-12-24T08:15:00+07:00",
      note: "   ",
    });

    expect(fields).toEqual({
      type: "transfer",
      amount: toVnd(500_000),
      accountId: ACC_MOMO,
      toAccountId: ACC_CASH,
      occurredAt: "2026-12-22T12:00:00+07:00",
      note: null,
    });
  });

  it("rejects invalid amounts and same-account transfers", () => {
    expect(
      buildUpdateFields({
        type: "income",
        amountText: "0",
        accountId: ACC_MOMO,
        toAccountId: null,
        envelopeId: null,
        dateDay: "2026-12-24",
        originalOccurredAt: "2026-12-24T08:15:00+07:00",
        note: "",
      }),
    ).toBeNull();

    expect(
      buildUpdateFields({
        type: "transfer",
        amountText: "100000",
        accountId: ACC_MOMO,
        toAccountId: ACC_MOMO,
        envelopeId: null,
        dateDay: "2026-12-24",
        originalOccurredAt: "2026-12-24T08:15:00+07:00",
        note: "",
      }),
    ).toBeNull();
  });
});
