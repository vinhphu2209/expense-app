import { z } from "zod";

import { PctSchema, VndAmountSchema, VndSchema } from "../money";

export const AccountSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(["asset", "liability"]),
  isDefault: z.boolean(),
  balance: VndSchema,
});
export type Account = z.infer<typeof AccountSchema>;

export const EnvelopeSchema = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  groupName: z.string(),
  name: z.string(),
  /** true = fund: it keeps a running balance (plan §3.2). */
  isFund: z.boolean(),
  targetAmount: VndAmountSchema.nullable(),
  /** Share of the month-end surplus; 0 for regular envelopes. */
  pourPct: PctSchema,
  icon: z.string().nullable(),
  isArchived: z.boolean(),
});
export type Envelope = z.infer<typeof EnvelopeSchema>;

export const FundSettingsInputSchema = z.object({
  envelopeId: z.uuid(),
  targetAmount: VndAmountSchema.nullable(),
  pourPct: PctSchema,
});
export type FundSettingsInput = z.input<typeof FundSettingsInputSchema>;

/** Sets the current balance of a fund or an account, for example when starting to use the app. */
export const SetBalanceSchema = z.object({ id: z.uuid(), balance: VndSchema });
export type SetBalanceInput = z.input<typeof SetBalanceSchema>;
