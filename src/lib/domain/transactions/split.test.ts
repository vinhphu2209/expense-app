import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { splitBill, SplitBillSchema, splitRemainder } from "./split";

const FOOD = "11111111-1111-4111-8111-111111111111";
const HOME = "22222222-2222-4222-8222-222222222222";
const PETS = "33333333-3333-4333-8333-333333333333";
const total = toVnd(450_001);

describe("splitBill", () => {
  it("gives the first envelope what the others leave, to the last đồng", () => {
    const others = [
      { envelopeId: HOME, amount: toVnd(150_000) },
      { envelopeId: PETS, amount: toVnd(100_000) },
    ];
    expect(splitBill(total, FOOD, others)).toEqual([
      { envelopeId: FOOD, amount: 200_001 },
      ...others,
    ]);
  });

  it("is not ready while something is missing, used twice or too large", () => {
    expect(splitBill(total, FOOD, [])).toBeNull();
    expect(splitBill(total, FOOD, [{ envelopeId: HOME, amount: null }])).toBeNull();
    expect(splitBill(total, FOOD, [{ envelopeId: "", amount: toVnd(1) }])).toBeNull();
    expect(splitBill(total, FOOD, [{ envelopeId: FOOD, amount: toVnd(1) }])).toBeNull();
    expect(splitBill(total, FOOD, [{ envelopeId: HOME, amount: total }])).toBeNull();
    expect(splitBill(total, FOOD, [{ envelopeId: HOME, amount: toVnd(0) }])).toBeNull();
  });

  it("shows by how much the others exceed the bill", () => {
    expect(splitRemainder(toVnd(100), [{ amount: toVnd(130) }, { amount: null }])).toBe(-30);
  });
});

describe("SplitBillSchema", () => {
  it("needs at least two different envelopes", () => {
    const bill = {
      splitId: PETS,
      accountId: HOME,
      occurredAt: "2026-12-10T12:00:00+07:00",
      note: " ",
    };
    const part = { envelopeId: FOOD, amount: 1000 };
    expect(SplitBillSchema.safeParse({ ...bill, parts: [part] }).success).toBe(false);
    expect(SplitBillSchema.safeParse({ ...bill, parts: [part, part] }).success).toBe(false);
    expect(
      SplitBillSchema.parse({ ...bill, parts: [part, { ...part, envelopeId: HOME }] }).note,
    ).toBeNull();
  });
});
