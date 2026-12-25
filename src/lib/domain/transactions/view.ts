import { z } from "zod";

import { VndAmountSchema } from "../money";

/** A saved transaction as the UI shows it. */
export const TransactionViewSchema = z.object({
  id: z.uuid(),
  type: z.enum(["expense", "income", "transfer"]),
  amount: VndAmountSchema,
  accountId: z.uuid(),
  toAccountId: z.uuid().nullable(),
  envelopeId: z.uuid().nullable(),
  note: z.string().nullable(),
  occurredAt: z.string(),
  /** An expense in a closed month: it cannot be edited or deleted. */
  isLocked: z.boolean(),
  /** One of several expenses that a bill was split into. */
  isSplit: z.boolean(),
});
export type TransactionView = z.infer<typeof TransactionViewSchema>;
