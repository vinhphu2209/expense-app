import type { z } from "zod";

import { TransactionViewSchema } from "../transactions";

/** One of the largest expenses of a month. */
export const LargeExpenseSchema = TransactionViewSchema.pick({
  id: true,
  amount: true,
  envelopeId: true,
  note: true,
  occurredAt: true,
});
export type LargeExpense = z.infer<typeof LargeExpenseSchema>;
