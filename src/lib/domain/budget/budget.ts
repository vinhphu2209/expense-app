import { z } from "zod";

import { pctFromVnd, pctOfVnd, PctSchema, type Vnd, VndPlannedSchema } from "../money";
import { MonthKeySchema } from "../time";

/** `overrideAmount` replaces the computed amount, and `pct` then follows it (plan §3.4). */
export const BudgetLineInputSchema = z.object({
  envelopeId: z.uuid(),
  pct: PctSchema,
  overrideAmount: VndPlannedSchema.nullable(),
});

export const SaveBudgetSchema = z
  .object({
    month: MonthKeySchema,
    income: VndPlannedSchema,
    lines: z.array(BudgetLineInputSchema).max(100),
  })
  .refine(({ lines }) => new Set(lines.map((l) => l.envelopeId)).size === lines.length, {
    message: "Each envelope can appear once",
    path: ["lines"],
  });
export type SaveBudgetInput = z.input<typeof SaveBudgetSchema>;

/** Planned amount of one envelope: the override, or the income share rounded to thousands. */
export function assignedAmount(
  income: Vnd,
  line: { pct: number; overrideAmount: Vnd | null },
): Vnd {
  return line.overrideAmount ?? pctOfVnd(income, line.pct);
}

/** Percentage of one envelope: the share of a typed amount, or `pct` when there is no income. */
export function assignedPct(
  income: Vnd,
  line: { pct: number; overrideAmount: Vnd | null },
): number {
  if (line.overrideAmount === null) return line.pct;
  return pctFromVnd(line.overrideAmount, income) ?? line.pct;
}
