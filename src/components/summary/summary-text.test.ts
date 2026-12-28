import { describe, expect, it } from "vitest";

import { type Envelope, type MonthSummary, toVnd, ZERO_VND } from "@/lib/domain";

import { budgetVerdict, expenseText, fundText, savingsVerdict, summaryNotes } from "./summary-text";

const envelope: Envelope = {
  id: "11111111-1111-4111-8111-111111111111",
  groupId: "11111111-1111-4111-8111-111111111119",
  groupName: "G",
  name: "Bills",
  isFund: false,
  targetAmount: null,
  pourPct: 0,
  icon: null,
  isArchived: false,
};

function summary(changes: Partial<MonthSummary> = {}): MonthSummary {
  return {
    income: toVnd(10_000_000),
    spent: toVnd(6_000_000),
    savings: { kept: toVnd(4_000_000), planned: toVnd(4_000_000), pct: 40 },
    spentFromFunds: ZERO_VND,
    spending: [],
    overBudget: [],
    funds: [],
    ...changes,
  };
}

describe("budgetVerdict", () => {
  it("is good when nothing is over budget", () => {
    expect(budgetVerdict(summary(), "closed").isGood).toBe(true);
  });

  it("counts the envelopes over budget and adds up the excess", () => {
    const item = { envelope, planned: ZERO_VND, spent: toVnd(150_000) };
    const overBudget = [
      { ...item, over: toVnd(150_000) },
      { ...item, over: toVnd(50_000) },
    ];
    expect(budgetVerdict(summary({ overBudget }), "closed")).toEqual({
      isGood: false,
      text: "2 danh mục vượt ngân sách, tổng 200.000đ",
    });
  });
});

describe("savingsVerdict", () => {
  const savings = (kept: number, planned: number) => ({
    kept: toVnd(kept),
    planned: toVnd(planned),
    pct: 0,
  });

  it("is good when at least the planned amount was kept", () => {
    expect(savingsVerdict(summary(), "closed")).toEqual({
      isGood: true,
      text: "Để dành đủ như dự tính",
    });
  });

  it("does not call a running month a success yet", () => {
    const early = summary({ savings: savings(9_800_000, 4_000_000) });
    expect(savingsVerdict(early, "running")?.text).toBe(
      "Còn chi được 5.800.000đ mà vẫn để dành đủ như dự tính",
    );
  });

  it("says how much is missing, and names spending from funds", () => {
    const result = savingsVerdict(
      summary({ savings: savings(3_000_000, 4_000_000), spentFromFunds: toVnd(800_000) }),
      "closed",
    );
    expect(result).toEqual({
      isGood: false,
      text: "Để dành ít hơn dự tính 1.000.000đ (đã chi từ quỹ 800.000đ)",
    });
  });

  it("says when more was spent than earned", () => {
    expect(savingsVerdict(summary({ savings: savings(-500_000, 0) }), "closed")?.text).toBe(
      "Chi nhiều hơn thu nhập 500.000đ",
    );
  });

  it("says nothing without an income", () => {
    expect(savingsVerdict(summary({ savings: null }), "closed")).toBeNull();
  });
});

describe("summaryNotes", () => {
  const input = { today: "2026-12-28", carriedIn: ZERO_VND, pendingCount: 0 };

  it("has nothing to add to a closed month, even before the month is over", () => {
    expect(summaryNotes(summary(), { ...input, status: "closed" })).toEqual([]);
  });

  it("says that a month that is not closed can still change its funds", () => {
    expect(summaryNotes(summary(), { ...input, status: "open" })).toEqual([
      "Tháng chưa đóng nên số dư quỹ còn thay đổi.",
    ]);
  });

  it("says that planned contributions are not in the fund balances", () => {
    const fund = {
      envelope,
      assigned: toVnd(300_000),
      spent: ZERO_VND,
      moved: ZERO_VND,
      balance: ZERO_VND,
      planned: toVnd(300_000),
    };
    expect(summaryNotes(summary({ funds: [fund] }), { ...input, status: "open" })).toContain(
      "Số dư quỹ chưa gồm phần dự tính góp, chỉ tính khi đóng tháng.",
    );
  });

  it("explains what changes the numbers or is missing from them", () => {
    const notes = summaryNotes(summary({ savings: null }), {
      ...input,
      status: "running",
      carriedIn: toVnd(300_000),
      pendingCount: 2,
    });
    expect(notes).toEqual([
      "Tính đến 28/12, tháng chưa hết nên các số còn thay đổi.",
      "Chưa nhập thu nhập nên chưa tính được phần để dành.",
      "Tháng trước vượt chi 300.000đ, sẽ trừ khi đóng tháng này, không tính trong các số ở đây.",
      "Chưa tính 2 khoản chưa chọn danh mục.",
    ]);
  });
});

describe("fundText", () => {
  const fund = {
    envelope,
    assigned: ZERO_VND,
    spent: ZERO_VND,
    moved: ZERO_VND,
    balance: ZERO_VND,
    planned: ZERO_VND,
  };

  it("names only what happened", () => {
    const used = { ...fund, assigned: toVnd(300_000), moved: toVnd(-50_000) };
    expect(fundText(used, "closed")).toBe("Góp 300.000đ · Điều chỉnh -50.000đ");
    expect(fundText(used, "open")).toBe("Dự tính góp 300.000đ · Điều chỉnh -50.000đ");
    expect(fundText(fund, "closed")).toBe("Không thay đổi trong tháng");
  });
});

describe("expenseText", () => {
  // 23:30 on the 30th in UTC is already the 31st in Vietnam.
  const expense = {
    id: envelope.id,
    amount: toVnd(45_000),
    envelopeId: envelope.id,
    note: " Tiền điện ",
    occurredAt: "2026-12-30T23:30:00Z",
  };

  it("shows the note, with the envelope and the day in Vietnam", () => {
    expect(expenseText(expense, "Bills")).toEqual({ title: "Tiền điện", detail: "Bills · 31/12" });
  });

  it("falls back to the envelope without a note", () => {
    expect(expenseText({ ...expense, note: null }, "Bills")).toEqual({
      title: "Bills",
      detail: "31/12",
    });
  });
});
