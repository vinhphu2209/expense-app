import { describe, expect, it } from "vitest";

import { toVnd, TransactionFieldsSchema } from "@/lib/domain";

import { isSameEntry, type SavedRow, toRow } from "./transaction-row";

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
const saved: SavedRow = { ...row, occurred_at: "2026-12-31T05:00:00+00:00", deleted_at: null };

describe("isSameEntry", () => {
  it("accepts a retry of the same entry, whatever the offset of the time", () => {
    expect(isSameEntry(saved, row)).toBe(true);
  });

  it.each<[string, Partial<SavedRow>]>([
    ["amount", { amount: toVnd(200_000) }],
    ["date", { occurred_at: "2027-01-01T05:00:00+00:00" }],
    ["envelope", { envelope_id: "33333333-3333-4333-8333-333333333333" }],
    ["note", { note: "lunch" }],
    ["deleted row", { deleted_at: "2027-01-01T00:00:00+00:00" }],
  ])("rejects a different %s", (_name, change) => {
    expect(isSameEntry({ ...saved, ...change }, row)).toBe(false);
  });
});
