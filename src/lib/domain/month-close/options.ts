import { z } from "zod";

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

/** `expectedNet` is the result the user saw; closing fails if the numbers changed since. */
export const CloseMonthSchema = z.object({
  month: MonthKeySchema,
  surplus: SurplusOptionSchema,
  overspend: OverspendOptionSchema.nullable(),
  expectedNet: z.number().int(),
});
export type CloseMonthInput = z.input<typeof CloseMonthSchema>;
