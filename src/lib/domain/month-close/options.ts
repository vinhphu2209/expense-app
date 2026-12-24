import { z } from "zod";

import { VndSchema } from "../money";
import { MonthKeySchema } from "../time";

/** What to do with funds that have reached their target (ADR-0018). */
export const SurplusOptionSchema = z.enum(["keep_pouring", "redistribute"]);
export type SurplusOption = z.infer<typeof SurplusOptionSchema>;

/** What to do when the regular envelopes overspend as a whole (ADR-0018). */
export const OverspendOptionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("leave") }),
  z.object({ kind: z.literal("one_fund"), fundId: z.uuid() }),
  z.object({ kind: z.literal("split_funds") }),
  z.object({ kind: z.literal("next_month") }),
]);
export type OverspendOption = z.infer<typeof OverspendOptionSchema>;

/** `expected…` is what the user saw in the preview; closing fails if the numbers changed since. */
export const CloseMonthSchema = z.object({
  month: MonthKeySchema,
  surplus: SurplusOptionSchema,
  overspend: OverspendOptionSchema.nullable(),
  expectedNet: VndSchema,
  expectedFunds: z
    .array(z.object({ envelopeId: z.uuid(), before: VndSchema, change: VndSchema }))
    .max(100),
});
export type CloseMonthInput = z.input<typeof CloseMonthSchema>;
