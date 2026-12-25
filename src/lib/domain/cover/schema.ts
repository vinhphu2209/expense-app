import { z } from "zod";

import { sumVnd, VndAmountSchema } from "../money";
import { MonthKeySchema } from "../time";

/** Covers an envelope below zero from others. `short` is how far below zero the user saw it. */
export const CoverEnvelopeSchema = z
  .object({
    month: MonthKeySchema,
    envelopeId: z.uuid(),
    short: VndAmountSchema,
    sources: z
      .array(z.object({ envelopeId: z.uuid(), amount: VndAmountSchema }))
      .min(1)
      .max(100),
  })
  .refine(
    ({ envelopeId, sources }) =>
      new Set([envelopeId, ...sources.map((s) => s.envelopeId)]).size === sources.length + 1,
    { message: "Sources are different from each other and from the envelope", path: ["sources"] },
  )
  .refine(({ short, sources }) => sumVnd(sources.map((s) => s.amount)) <= short, {
    message: "Sources cannot give more than what is missing",
    path: ["sources"],
  });
export type CoverEnvelopeInput = z.input<typeof CoverEnvelopeSchema>;

/** Gives back all that one envelope gave another in a month. `amount` is the total the user saw. */
export const UndoCoverSchema = z.object({
  month: MonthKeySchema,
  fromId: z.uuid(),
  toId: z.uuid(),
  amount: VndAmountSchema,
});
export type UndoCoverInput = z.input<typeof UndoCoverSchema>;
