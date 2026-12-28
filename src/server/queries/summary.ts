import { type LargeExpense, LargeExpenseSchema, type MonthKey, monthRange } from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

const LARGE_EXPENSE_COUNT = 5;

/**
 * The largest expenses of a month, without the monthly totals imported from the sheet. The parts of a
 * split bill count one by one, because each has its own envelope.
 */
export async function getLargestExpenses(
  supabase: SessionClient,
  month: MonthKey,
): Promise<LargeExpense[]> {
  const { from, to } = monthRange(month);
  const rows = unwrap(
    await supabase
      .from("transactions")
      .select("id, amount, envelope_id, note, occurred_at")
      .eq("type", "expense")
      .eq("status", "confirmed")
      .neq("source", "import")
      .is("deleted_at", null)
      .gte("occurred_at", from)
      .lt("occurred_at", to)
      .order("amount", { ascending: false })
      .order("id")
      .limit(LARGE_EXPENSE_COUNT),
  );
  return rows.map((row) =>
    LargeExpenseSchema.parse({
      id: row.id,
      amount: row.amount,
      envelopeId: row.envelope_id,
      note: row.note,
      occurredAt: row.occurred_at,
    }),
  );
}

/** Expenses of a month that still need an envelope: no total counts them yet. */
export async function countPendingIn(supabase: SessionClient, month: MonthKey): Promise<number> {
  const { from, to } = monthRange(month);
  const { count, error } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("type", "expense")
    .eq("status", "pending")
    .is("deleted_at", null)
    .gte("occurred_at", from)
    .lt("occurred_at", to);
  if (error) unwrap({ data: null, error });
  return count ?? 0;
}
