import type { z } from "zod";

import type { TransactionFieldsSchema } from "@/lib/domain";

/** Every column is set, so changing the type also clears what the new type does not use. */
export function toRow(fields: z.output<typeof TransactionFieldsSchema>) {
  return {
    type: fields.type,
    amount: fields.amount,
    account_id: fields.accountId,
    to_account_id: fields.type === "transfer" ? fields.toAccountId : null,
    envelope_id: fields.type === "expense" ? fields.envelopeId : null,
    note: fields.note,
    occurred_at: fields.occurredAt,
    status: "confirmed" as const,
  };
}

export type TransactionRow = ReturnType<typeof toRow>;

export type SavedRow = Omit<TransactionRow, "status" | "note"> & {
  note: string | null;
  deleted_at: string | null;
  split_id: string | null;
};

/** Columns that a saved row needs to be compared with what is sent again. */
export const SAVED_ROW_COLUMNS =
  "type, amount, account_id, to_account_id, envelope_id, note, occurred_at, deleted_at, split_id";

/**
 * True when a saved row is still there and holds exactly what is being sent again. A part of a
 * split bill is never the same entry: the other parts would be missed.
 */
export function isSameEntry(saved: SavedRow, row: TransactionRow): boolean {
  return saved.split_id === null && hasSameFields(saved, row);
}

/** True when the saved rows are exactly the parts of the bill that is being sent again. */
export function isSameBill(
  saved: readonly SavedRow[],
  splitId: string,
  rows: readonly TransactionRow[],
): boolean {
  return (
    saved.length === rows.length &&
    saved.every((part) => part.split_id === splitId) &&
    rows.every((row) => saved.some((part) => hasSameFields(part, row)))
  );
}

function hasSameFields(saved: SavedRow, row: TransactionRow): boolean {
  return (
    saved.deleted_at === null &&
    saved.type === row.type &&
    saved.amount === row.amount &&
    saved.account_id === row.account_id &&
    saved.to_account_id === row.to_account_id &&
    saved.envelope_id === row.envelope_id &&
    (saved.note ?? null) === (row.note ?? null) &&
    // The database writes the same instant with another offset.
    Date.parse(saved.occurred_at) === Date.parse(row.occurred_at)
  );
}
