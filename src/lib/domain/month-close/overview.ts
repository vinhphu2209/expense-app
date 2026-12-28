import { z } from "zod";

import { VndPlannedSchema, VndSchema } from "../money";
import { MonthKeySchema } from "../time";

/** One envelope in one month. `available` is assigned − spent, plus the old balance for a fund. */
export const EnvelopeMonthSchema = z.object({
  envelopeId: z.uuid(),
  pct: z.number(),
  assigned: VndPlannedSchema,
  isOverride: z.boolean(),
  spent: VndPlannedSchema,
  /** Moved in (positive) or out (negative) by a month close or by hand. */
  moved: VndSchema,
  available: VndSchema,
  /** The part of `available` that a fund gets from months not closed yet; zero for the rest. */
  planned: VndPlannedSchema,
});
export type EnvelopeMonth = z.infer<typeof EnvelopeMonthSchema>;

export const MonthOverviewSchema = z.object({
  month: MonthKeySchema,
  income: VndPlannedSchema,
  carriedIn: VndPlannedSchema,
  isClosed: z.boolean(),
  closedNet: VndSchema.nullable(),
  closedUncovered: VndPlannedSchema.nullable(),
  /** True for the latest closed month only. */
  canReopen: z.boolean(),
  lines: z.array(EnvelopeMonthSchema),
});
export type MonthOverview = z.infer<typeof MonthOverviewSchema>;
