import { describe, expect, it } from "vitest";

import { TransactionFieldsSchema } from ".";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const base = { amount: 45_000, accountId: A, occurredAt: "2026-12-24T12:00:00+07:00", note: null };

describe("TransactionFieldsSchema", () => {
  it("needs an envelope for an expense", () => {
    expect(TransactionFieldsSchema.safeParse({ type: "expense", ...base }).success).toBe(false);
    expect(
      TransactionFieldsSchema.safeParse({ type: "expense", ...base, envelopeId: B }).success,
    ).toBe(true);
  });

  it("never keeps an envelope on a transfer", () => {
    const parsed = TransactionFieldsSchema.parse({
      type: "transfer",
      ...base,
      toAccountId: B,
      envelopeId: B,
    });
    expect(parsed).not.toHaveProperty("envelopeId");
  });

  it("rejects a transfer to the same account and amounts that are not positive integers", () => {
    expect(
      TransactionFieldsSchema.safeParse({ type: "transfer", ...base, toAccountId: A }).success,
    ).toBe(false);
    for (const amount of [0, -1, 1.5]) {
      expect(TransactionFieldsSchema.safeParse({ type: "income", ...base, amount }).success).toBe(
        false,
      );
    }
  });

  it("stores an empty note as null", () => {
    expect(TransactionFieldsSchema.parse({ type: "income", ...base, note: "  " }).note).toBeNull();
  });
});
