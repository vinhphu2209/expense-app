import { describe, expect, it } from "vitest";

import { type Account, type Envelope, toVnd, ZERO_VND } from "@/lib/domain";

import {
  alertText,
  appendDigit,
  appendTripleZero,
  applyTemplate,
  buildOccurredAt,
  buildQuickAddFields,
  digitsFromVnd,
  findDefaultAccountId,
  formatDigitDisplay,
  formatShortDay,
  groupEnvelopesByGroup,
  MAX_AMOUNT_DIGITS,
  nextAttempt,
  parseDigitAmount,
  pickTopEnvelopes,
  previousCalendarDay,
  quickAddSuccessMessage,
  removeLastDigit,
  resolveTransferTarget,
  usableTemplates,
} from "./quick-add-logic";

const ACC_MOMO = "11111111-1111-4111-8111-111111111111";
const ACC_CASH = "22222222-2222-4222-8222-222222222222";
const ACC_BNPL = "33333333-3333-4333-8333-333333333333";
const GRP_LIVING = "44444444-4444-4444-8444-444444444444";
const GRP_FIXED = "55555555-5555-4555-8555-555555555555";

function makeAccount(id: string, name: string, isDefault = false): Account {
  return { id, name, type: "asset", isDefault, balance: ZERO_VND };
}

function makeEnvelope(id: string, name: string, groupName: string, groupId = GRP_LIVING): Envelope {
  return {
    id,
    groupId,
    groupName,
    name,
    isFund: false,
    targetAmount: null,
    pourPct: 0,
    icon: "utensils",
    isArchived: false,
  };
}

describe("amount digit string helpers", () => {
  it("ignores leading zeros and non-digits", () => {
    expect(appendDigit("", "0")).toBe("");
    expect(appendDigit("", "a")).toBe("");
    expect(appendDigit("", "4")).toBe("4");
    expect(appendDigit("4", "5")).toBe("45");
  });

  it("stops appending at MAX_AMOUNT_DIGITS", () => {
    const maxed = "9".repeat(MAX_AMOUNT_DIGITS);
    expect(appendDigit(maxed, "1")).toBe(maxed);
  });

  it("appends 000 only when non-empty and within the digit limit", () => {
    expect(appendTripleZero("")).toBe("");
    expect(appendTripleZero("45")).toBe("45000");
    const nearMax = "1".repeat(MAX_AMOUNT_DIGITS - 2);
    expect(appendTripleZero(nearMax)).toBe(nearMax);
  });

  it("removes the last digit safely", () => {
    expect(removeLastDigit("450")).toBe("45");
    expect(removeLastDigit("4")).toBe("");
    expect(removeLastDigit("")).toBe("");
  });

  it("converts between Vnd and formatted display strings", () => {
    expect(digitsFromVnd(undefined)).toBe("");
    expect(digitsFromVnd(toVnd(1_250_000))).toBe("1250000");
    expect(parseDigitAmount("")).toBeNull();
    expect(parseDigitAmount("1250000")).toBe(toVnd(1_250_000));
    expect(formatDigitDisplay("")).toBe("0đ");
    expect(formatDigitDisplay("1250000")).toBe("1.250.000đ");
  });
});

describe("pickTopEnvelopes", () => {
  const envelopes = [
    makeEnvelope("e1", "Ăn uống", "Sinh hoạt"),
    makeEnvelope("e2", "Di chuyển", "Sinh hoạt"),
    makeEnvelope("e3", "Nhà ở", "Cố định", GRP_FIXED),
    makeEnvelope("e4", "Hóa đơn", "Cố định", GRP_FIXED),
    makeEnvelope("e5", "Giải trí", "Phát sinh"),
    makeEnvelope("e6", "Mua sắm", "Phát sinh"),
    makeEnvelope("e7", "Sức khỏe", "Phát sinh"),
  ];

  it("puts suggested envelopes first, deduplicates, ignores unknown ids, and fills to 6", () => {
    const result = pickTopEnvelopes(envelopes, ["e7", "unknown", "e4", "e7"]);
    expect(result.map((item) => item.id)).toEqual(["e7", "e4", "e1", "e2", "e3", "e5"]);
  });

  it("returns all available envelopes when fewer than 6 exist", () => {
    const shortList = envelopes.slice(0, 3);
    expect(pickTopEnvelopes(shortList, ["e3"]).map((item) => item.id)).toEqual(["e3", "e1", "e2"]);
  });
});

describe("groupEnvelopesByGroup", () => {
  it("groups envelopes by groupName while preserving order", () => {
    const envelopes = [
      makeEnvelope("e1", "Nhà ở", "Cố định", GRP_FIXED),
      makeEnvelope("e2", "Ăn uống", "Sinh hoạt", GRP_LIVING),
      makeEnvelope("e3", "Hóa đơn", "Cố định", GRP_FIXED),
    ];
    const groups = groupEnvelopesByGroup(envelopes);
    expect(groups.map((group) => [group.groupName, group.envelopes.map((e) => e.id)])).toEqual([
      ["Cố định", ["e1", "e3"]],
      ["Sinh hoạt", ["e2"]],
    ]);
  });
});

describe("account helpers", () => {
  const accounts = [
    makeAccount(ACC_CASH, "Tiền mặt"),
    makeAccount(ACC_MOMO, "MoMo", true),
    makeAccount(ACC_BNPL, "Shopee Later"),
  ];

  it("picks the default account or falls back to the first account", () => {
    expect(findDefaultAccountId(accounts)).toBe(ACC_MOMO);
    expect(findDefaultAccountId([makeAccount(ACC_CASH, "Tiền mặt")])).toBe(ACC_CASH);
    expect(findDefaultAccountId([])).toBeNull();
  });

  it("picks a transfer destination distinct from the source account", () => {
    expect(resolveTransferTarget(accounts, ACC_MOMO, null)).toBe(ACC_CASH);
    expect(resolveTransferTarget(accounts, ACC_MOMO, ACC_MOMO)).toBe(ACC_CASH);
    expect(resolveTransferTarget(accounts, ACC_MOMO, ACC_BNPL)).toBe(ACC_BNPL);
    expect(resolveTransferTarget([makeAccount(ACC_MOMO, "MoMo", true)], ACC_MOMO, null)).toBeNull();
  });
});

describe("date helpers", () => {
  it("computes the previous calendar day across month and year boundaries", () => {
    expect(previousCalendarDay("2026-12-24")).toBe("2026-12-23");
    expect(previousCalendarDay("2026-03-01")).toBe("2026-02-28");
    expect(previousCalendarDay("2024-03-01")).toBe("2024-02-29");
    expect(previousCalendarDay("2027-01-01")).toBe("2026-12-31");
  });

  it("formats short Vietnamese day labels", () => {
    expect(formatShortDay("2026-12-24")).toBe("24/12");
  });

  it("uses exact now for default or today in Vietnam and noon UTC+7 for past days", () => {
    // 2026-12-31T17:30:00.000Z is 2027-01-01 00:30 in Asia/Ho_Chi_Minh.
    const now = new Date("2026-12-31T17:30:00.000Z");
    expect(buildOccurredAt(null, now)).toBe("2026-12-31T17:30:00.000Z");
    expect(buildOccurredAt("2027-01-01", now)).toBe("2026-12-31T17:30:00.000Z");
    expect(buildOccurredAt("2026-12-31", now)).toBe("2026-12-31T12:00:00+07:00");
  });
});

describe("buildQuickAddFields", () => {
  const now = new Date("2026-12-24T12:00:00+07:00");
  const ENV_FOOD = "66666666-6666-4666-8666-666666666666";

  it("requires an envelope for expense and trims notes", () => {
    expect(
      buildQuickAddFields({
        type: "expense",
        digits: "45000",
        accountId: ACC_MOMO,
        toAccountId: ACC_CASH,
        envelopeId: null,
        selectedDate: null,
        note: "",
        now,
      }),
    ).toBeNull();

    expect(
      buildQuickAddFields({
        type: "expense",
        digits: "45000",
        accountId: ACC_MOMO,
        toAccountId: ACC_CASH,
        envelopeId: ENV_FOOD,
        selectedDate: null,
        note: "  Cà phê sáng  ",
        now,
      }),
    ).toEqual({
      type: "expense",
      amount: toVnd(45_000),
      accountId: ACC_MOMO,
      envelopeId: ENV_FOOD,
      occurredAt: now.toISOString(),
      note: "Cà phê sáng",
    });
  });

  it("omits envelope for income and requires two distinct accounts for transfer", () => {
    expect(
      buildQuickAddFields({
        type: "income",
        digits: "15000000",
        accountId: ACC_MOMO,
        toAccountId: ACC_CASH,
        envelopeId: ENV_FOOD,
        selectedDate: "2026-12-20",
        note: "   ",
        now,
      }),
    ).toEqual({
      type: "income",
      amount: toVnd(15_000_000),
      accountId: ACC_MOMO,
      occurredAt: "2026-12-20T12:00:00+07:00",
      note: null,
    });

    expect(
      buildQuickAddFields({
        type: "transfer",
        digits: "500000",
        accountId: ACC_MOMO,
        toAccountId: ACC_MOMO,
        envelopeId: ENV_FOOD,
        selectedDate: null,
        note: "",
        now,
      }),
    ).toBeNull();

    expect(
      buildQuickAddFields({
        type: "transfer",
        digits: "500000",
        accountId: ACC_MOMO,
        toAccountId: ACC_CASH,
        envelopeId: ENV_FOOD,
        selectedDate: null,
        note: "Rút tiền mặt",
        now,
      }),
    ).toEqual({
      type: "transfer",
      amount: toVnd(500_000),
      accountId: ACC_MOMO,
      toAccountId: ACC_CASH,
      occurredAt: now.toISOString(),
      note: "Rút tiền mặt",
    });
  });

  it("formats Vietnamese toast messages for each transaction type", () => {
    expect(quickAddSuccessMessage("expense", toVnd(45_000))).toBe("Đã lưu chi tiêu 45.000đ");
    expect(quickAddSuccessMessage("income", toVnd(1_000_000))).toBe("Đã lưu thu nhập 1.000.000đ");
    expect(quickAddSuccessMessage("transfer", toVnd(200_000))).toBe("Đã lưu chuyển khoản 200.000đ");
  });

  it("drops a prefilled amount that is too long instead of cutting it", () => {
    expect(digitsFromVnd(toVnd(1_234_567_890_123))).toBe("");
  });
});

describe("nextAttempt", () => {
  const draft = {
    type: "expense",
    digits: "50000",
    accountId: ACC_MOMO,
    toAccountId: null,
    envelopeId: "66666666-6666-4666-8666-666666666666",
    selectedDate: null,
    note: "",
  } as const;
  const start = new Date("2026-12-31T10:00:00+07:00");
  const later = new Date("2026-12-31T10:05:00+07:00");
  const first = nextAttempt(null, draft, start, "id-1");

  it("sends an unchanged draft again as the same entry with the same time", () => {
    expect(nextAttempt(first, draft, later, "id-2")).toEqual(first);
  });

  it("keeps the id but takes the new time when the draft changed", () => {
    const changed = nextAttempt(first, { ...draft, digits: "200000" }, later, "id-2");
    expect(changed).toMatchObject({ clientId: "id-1", now: later });
  });

  it("takes the new time after midnight, because the screen says today", () => {
    const tomorrow = new Date("2027-01-01T00:01:00+07:00");
    expect(nextAttempt(first, draft, tomorrow, "id-2").now).toEqual(tomorrow);
  });

  it("starts a new entry once the previous one is confirmed", () => {
    expect(nextAttempt(null, draft, later, "id-2").clientId).toBe("id-2");
  });
});

describe("alertText", () => {
  it("names the envelope and what is left or missing", () => {
    const near = { kind: "near", pct: 85, left: toVnd(150_000) } as const;
    expect(alertText("Food", near)).toBe("Food đã dùng 85%, còn 150.000đ");
    expect(alertText("Food", { ...near, pct: 100, left: toVnd(0) })).toBe(
      "Food đã dùng hết ngân sách",
    );
    expect(alertText("Food", { kind: "over", by: toVnd(20_000) })).toBe("Food đang âm 20.000đ");
  });
});

describe("applyTemplate", () => {
  const coffee = { label: "Coffee", amount: toVnd(25_000), accountId: ACC_CASH };
  const parking = { label: "Parking", amount: null, accountId: ACC_MOMO };
  const empty = { digits: "", note: "", accountId: ACC_MOMO };

  it("fills in the entry and remembers the account that was selected before", () => {
    expect(applyTemplate(empty, null, coffee)).toEqual({
      digits: "25000",
      note: "Coffee",
      accountId: ACC_CASH,
      fill: { digits: "25000", note: "Coffee", accountBefore: ACC_MOMO },
    });
  });

  it("drops what an earlier template filled in, but keeps the account from before it", () => {
    const first = applyTemplate(empty, null, coffee);
    const second = applyTemplate(first, first.fill, parking);
    expect(second).toMatchObject({ digits: "", note: "Parking" });
    expect(applyTemplate(second, second.fill, coffee).fill.accountBefore).toBe(ACC_MOMO);
  });

  it("keeps what the user typed where the template has nothing to say", () => {
    const typed = { digits: "5000", note: "with Lan", accountId: ACC_MOMO };
    expect(applyTemplate(typed, null, parking)).toMatchObject({ digits: "5000", note: "with Lan" });
    expect(applyTemplate(typed, null, coffee)).toMatchObject({ digits: "25000", note: "with Lan" });
  });
});

describe("usableTemplates", () => {
  it("hides templates whose envelope or account is archived", () => {
    const envelope = makeEnvelope("66666666-6666-4666-8666-666666666666", "Food", "Living");
    const template = {
      id: "77777777-7777-4777-8777-777777777777",
      label: "Coffee",
      amount: null,
      envelopeId: envelope.id,
      accountId: ACC_CASH,
    };
    const accounts = [makeAccount(ACC_CASH, "Cash")];
    expect(usableTemplates([template], [envelope], accounts)).toEqual([template]);
    expect(usableTemplates([template], [], accounts)).toEqual([]);
    expect(usableTemplates([template], [envelope], [makeAccount(ACC_MOMO, "MoMo")])).toEqual([]);
  });
});
