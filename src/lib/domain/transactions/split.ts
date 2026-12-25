import { z } from "zod";

import { subVnd, sumVnd, type Vnd, VndAmountSchema } from "../money";
import { transactionBase } from "./schema";

export const MAX_SPLIT_PARTS = 8;

/** One bill for several envelopes. `splitId` is the idempotency key of the whole bill. */
export const SplitBillSchema = z.object({
  splitId: z.uuid(),
  accountId: transactionBase.accountId,
  occurredAt: transactionBase.occurredAt,
  note: transactionBase.note,
  parts: z
    .array(z.object({ envelopeId: z.uuid(), amount: VndAmountSchema }))
    .min(2)
    .max(MAX_SPLIT_PARTS)
    .refine((parts) => new Set(parts.map((part) => part.envelopeId)).size === parts.length, {
      message: "Every envelope can be used once",
    }),
});
export type SplitBillInput = z.input<typeof SplitBillSchema>;
export type SplitPart = SplitBillInput["parts"][number];

/**
 * Parts of a bill in which the first envelope takes what the others leave, so that they always add
 * up to the total. Null while an envelope is missing or used twice, or an amount is not positive.
 */
export function splitBill(
  total: Vnd,
  firstEnvelopeId: string,
  others: readonly { envelopeId: string; amount: Vnd | null }[],
): SplitPart[] | null {
  const parts = [
    { envelopeId: firstEnvelopeId, amount: splitRemainder(total, others) },
    ...others.map(({ envelopeId, amount }) => ({ envelopeId, amount })),
  ];
  const parsed = SplitBillSchema.shape.parts.safeParse(parts);
  return parsed.success ? parsed.data : null;
}

/** What is left of the bill for the first envelope; negative when the others exceed the total. */
export function splitRemainder(total: Vnd, others: readonly { amount: Vnd | null }[]): Vnd {
  return subVnd(total, sumVnd(others.flatMap(({ amount }) => (amount === null ? [] : [amount]))));
}
