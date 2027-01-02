import { assignedAmount, assignedPct, type Vnd } from "@/lib/domain";

import "server-only";

type Line = { envelopeId: string; pct: number; overrideAmount: Vnd | null };

/** Budget lines as fn_save_budget and fn_start_over take them. */
export function toBudgetLines(
  income: Vnd,
  lines: readonly Line[],
): { envelope_id: string; pct: number; assigned_amount: Vnd; is_override: boolean }[] {
  return lines.map((line) => ({
    envelope_id: line.envelopeId,
    pct: assignedPct(income, line),
    assigned_amount: assignedAmount(income, line),
    is_override: line.overrideAmount !== null,
  }));
}
