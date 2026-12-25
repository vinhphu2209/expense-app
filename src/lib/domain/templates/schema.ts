import { z } from "zod";

import { VndAmountSchema } from "../money";

export const MAX_TEMPLATES = 12;

/**
 * An expense that is entered often. The id is made by the client, so sending a new template twice
 * creates one.
 */
export const QuickTemplateSchema = z.object({
  id: z.uuid(),
  /** Shown on the button and used as the note. */
  label: z.string().trim().min(1).max(30),
  /** Null when the amount is different every time. */
  amount: VndAmountSchema.nullable(),
  envelopeId: z.uuid(),
  accountId: z.uuid(),
});
export type QuickTemplate = z.output<typeof QuickTemplateSchema>;
export type SaveTemplateInput = z.input<typeof QuickTemplateSchema>;
