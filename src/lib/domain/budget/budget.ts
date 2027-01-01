import { z } from "zod";

import {
  pctFromVnd,
  pctOfVnd,
  PctSchema,
  sumPct,
  sumVnd,
  type Vnd,
  VndPlannedSchema,
} from "../money";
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

type PlannedLine = { pct: number; overrideAmount: Vnd | null };

/** Planned amount of one envelope: the override, or the income share rounded to thousands. */
export function assignedAmount(income: Vnd, line: PlannedLine): Vnd {
  return line.overrideAmount ?? pctOfVnd(income, line.pct);
}

/** The share of a typed amount, or `pct` when nothing was typed or there is no income. */
function shareOfIncome(income: Vnd, line: PlannedLine): number {
  if (line.overrideAmount === null) return line.pct;
  return pctFromVnd(line.overrideAmount, income) ?? line.pct;
}

/** Percentage of one envelope as it is shown and saved: at most 100, as the database requires. */
export function assignedPct(income: Vnd, line: PlannedLine): number {
  return Math.min(shareOfIncome(income, line), 100);
}

/**
 * Percentage of the income that is planned, above 100 when it is too much. Exactly 100 when the
 * amounts add up to the income, although the rounded percentages may not.
 */
export function totalPct(income: Vnd, lines: readonly PlannedLine[]): number {
  const assigned = sumVnd(lines.map((line) => assignedAmount(income, line)));
  if (income > 0 && assigned === income) return 100;
  return sumPct(lines.map((line) => shareOfIncome(income, line)));
}
