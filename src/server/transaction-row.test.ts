import { describe, expect, it } from "vitest";

import { toVnd, TransactionFieldsSchema } from "@/lib/domain";

import { isSameBill, isSameEntry, type SavedRow, toRow } from "./transaction-row";

const row = toRow(
  TransactionFieldsSchema.parse({
    type: "expense",
    amount: 50_000,
    accountId: "11111111-1111-4111-8111-111111111111",
    envelopeId: "22222222-2222-4222-8222-222222222222",
    note: null,
    occurredAt: "2026-12-31T12:00:00+07:00",
  }),
);
const saved: SavedRow = {
  ...row,
  occurred_at: "2026-12-31T05:00:00+00:00",
  deleted_at: null,
  split_id: null,
};

describe("isSameEntry", () => {
  it("accepts a retry of the same entry, whatever the offset of the time", () => {
    expect(isSameEntry(saved, row)).toBe(true);
  });

  it.each<[string, Partial<SavedRow>]>([
    ["amount", { amount: toVnd(200_000) }],
    ["date", { occurred_at: "2027-01-01T05:00:00+00:00" }],
    ["envelope", { envelope_id: "33333333-3333-4333-8333-333333333333" }],
    ["note", { note: "lunch" }],
    ["split bill", { split_id: "44444444-4444-4444-8444-444444444444" }],
    ["deleted row", { deleted_at: "2027-01-01T00:00:00+00:00" }],
  ])("rejects a different %s", (_name, change) => {
    expect(isSameEntry({ ...saved, ...change }, row)).toBe(false);
  });
});

describe("isSameBill", () => {
  const splitId = "44444444-4444-4444-8444-444444444444";
  const other = {
    ...row,
    amount: toVnd(20_000),
    envelope_id: "33333333-3333-4333-8333-333333333333",
  };
  const first: SavedRow = { ...saved, split_id: splitId };
  const second: SavedRow = { ...first, amount: other.amount, envelope_id: other.envelope_id };

  it("accepts a retry of the same parts in any order", () => {
    expect(isSameBill([second, first], splitId, [row, other])).toBe(true);
  });

  it.each<[string, SavedRow[]]>([
    ["a part is missing", [first]],
    ["there is one part more", [first, second, { ...second, amount: toVnd(1) }]],
    ["a part was edited", [first, { ...second, amount: toVnd(1) }]],
    ["a part was deleted", [first, { ...second, deleted_at: "2027-01-01T00:00:00+00:00" }]],
    ["a normal expense was saved first", [{ ...first, split_id: null }]],
  ])("rejects it when %s", (_name, parts) => {
    expect(isSameBill(parts, splitId, [row, other])).toBe(false);
  });
});
