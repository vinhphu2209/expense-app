import { z } from "zod";

import { parseVnd } from "../money";
import { transactionBase } from "../transactions/schema";

/** Smaller amounts are a slip: "45" was meant to be "45k". */
const MIN_INGEST_AMOUNT = 1_000;

const optionalName = z
  .string()
  .normalize("NFC")
  .trim()
  .max(60)
  .nullish()
  .transform((name) => name || null);

/**
 * An expense sent by a Shortcut (docs/architecture/api.md). Shortcuts send an empty text for
 * anything that was left out, so empty means missing.
 */
export const IngestExpenseSchema = z.object({
  /** Any text that is different for every expense: the same one sent twice saves one row. */
  clientId: z.string().trim().min(1).max(200),
  amount: z.union([z.string().max(40), z.number()]).transform((value, context) => {
    const amount = parseVnd(String(value));
    if (amount !== null && amount >= MIN_INGEST_AMOUNT) return amount;
    context.addIssue({ code: "custom", message: "Not an amount of at least 1,000 đồng" });
    return z.NEVER;
  }),
  /** Name or alias. Without a known one the expense waits for an envelope. */
  envelope: optionalName,
  /** Name; the default account when missing. */
  account: optionalName,
  note: transactionBase.note.optional().transform((note) => note ?? null),
  /** The limits only catch a wrong date format of a Shortcut. */
  occurredAt: z
    .union([z.literal(""), transactionBase.occurredAt.regex(/^20[2-9]\d-/)])
    .nullish()
    .transform((value) => value || null),
});
export type IngestExpense = z.output<typeof IngestExpenseSchema>;

export const TokenLabelSchema = z.string().trim().min(1).max(30);

/** An API token as the settings page shows it; the token itself is shown once, when created. */
export type ApiToken = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
};
