import { describe, expect, it } from "vitest";

import { type Account, toVnd } from "@/lib/domain";

import { monthFromInput, payingAccountId, payingAccounts } from "./bills-logic";

const account = (id: string, type: Account["type"]): Account => ({
  id,
  name: id,
  type,
  isDefault: false,
  balance: toVnd(0),
});
const accounts = [
  account("momo", "asset"),
  account("cash", "asset"),
  account("later", "liability"),
];

describe("bills logic", () => {
  it("reads a month field", () => {
    expect(monthFromInput("2026-12")).toBe("2026-12-01");
    expect(monthFromInput("")).toBeNull();
    expect(monthFromInput("2026-13")).toBeNull();
  });

  it("pays a debt only from accounts that hold money", () => {
    expect(payingAccounts(accounts, null)).toHaveLength(3);
    expect(payingAccounts(accounts, "later").map(({ id }) => id)).toEqual(["momo", "cash"]);
  });

  it("falls back when the usual account cannot be used", () => {
    expect(payingAccountId(accounts, { accountId: "cash", toAccountId: null })).toBe("cash");
    expect(payingAccountId(accounts, { accountId: "archived", toAccountId: null })).toBe("momo");
    expect(payingAccountId([], null)).toBeNull();
  });
});
