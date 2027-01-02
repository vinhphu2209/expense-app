import { z } from "zod";

import { VndAmountSchema, VndSchema } from "../money";
import { MonthKeySchema } from "../time";

/** What to do with funds that have reached their target (ADR-0018). */
export const SurplusOptionSchema = z.enum(["keep_pouring", "redistribute"]);
export type SurplusOption = z.infer<typeof SurplusOptionSchema>;

/** Whether a surplus first brings funds below zero back to zero (ADR-0028). */
export const ShortfallOptionSchema = z.enum(["by_percentage", "refill_first"]);
export type ShortfallOption = z.infer<typeof ShortfallOptionSchema>;

/**
 * One way to cover a part of the overspending of the regular envelopes (ADR-0026):
 * - `fund`: a fund pays, for good
 * - `loan`: a fund pays now, and the budget of `payerId` gives it back in monthly installments
 * - `budget`: taken from what a regular envelope gets next month
 * - `next_month`: carried into the result of next month
 */
export const OverspendPartSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("fund"), fundId: z.uuid(), amount: VndAmountSchema }),
    z.object({
      kind: z.literal("loan"),
      fundId: z.uuid(),
      amount: VndAmountSchema,
      payerId: z.uuid(),
      monthly: VndAmountSchema,
    }),
    z.object({ kind: z.literal("budget"), envelopeId: z.uuid(), amount: VndAmountSchema }),
    z.object({ kind: z.literal("next_month"), amount: VndAmountSchema }),
  ])
  .refine((part) => part.kind !== "loan" || part.payerId !== part.fundId, {
    message: "A fund cannot pay itself back",
  })
  .refine((part) => part.kind !== "loan" || part.monthly <= part.amount, {
    message: "An installment cannot be more than the loan",
  });
export type OverspendPart = z.infer<typeof OverspendPartSchema>;

/** A choice that can be remembered for the next close, because it needs no amounts. */
export type OverspendPreset =
  { kind: "one_fund"; fundId: string } | { kind: "split_funds" } | { kind: "next_month" };

export const OverspendChoiceSchema = z.enum(["one_fund", "split_funds", "next_month", "combined"]);
export type OverspendChoice = z.infer<typeof OverspendChoiceSchema>;

/** `expected…` is what the user saw in the preview; closing fails if the numbers changed since. */
export const CloseMonthSchema = z.object({
  month: MonthKeySchema,
  surplus: SurplusOptionSchema,
  shortfall: ShortfallOptionSchema,
  overspend: z.array(OverspendPartSchema).max(50),
  /** Where the parts come from, to preselect it at the next close; null without overspending. */
  choice: OverspendChoiceSchema.nullable(),
  expectedNet: VndSchema,
  expectedFunds: z
    .array(z.object({ envelopeId: z.uuid(), before: VndSchema, change: VndSchema }))
    .max(100),
});
export type CloseMonthInput = z.input<typeof CloseMonthSchema>;
