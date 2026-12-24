import {
  type MonthKey,
  monthKeyOf,
  monthRange,
  rankEnvelopes,
  type TransactionView,
  TransactionViewSchema,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

const HISTORY_SIZE = 200;

/** The latest closed month, or null. This month and every earlier one is frozen (plan §3.5). */
async function getLatestClosedMonth(supabase: SessionClient): Promise<string | null> {
  const rows = unwrap(
    await supabase
      .from("budget_months")
      .select("month")
      .not("closed_at", "is", null)
      .order("month", { ascending: false })
      .limit(1),
  );
  return rows[0]?.month ?? null;
}

/** Transactions of a month in Vietnam time, newest first. */
export async function getTransactions(
  supabase: SessionClient,
  month: MonthKey,
): Promise<TransactionView[]> {
  const { from, to } = monthRange(month);
  const [rows, latestClosed] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, type, amount, account_id, to_account_id, envelope_id, note, occurred_at")
      .is("deleted_at", null)
      .gte("occurred_at", from)
      .lt("occurred_at", to)
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false }),
    getLatestClosedMonth(supabase),
  ]);
  return unwrap(rows).map((row) =>
    TransactionViewSchema.parse({
      id: row.id,
      type: row.type,
      amount: row.amount,
      accountId: row.account_id,
      toAccountId: row.to_account_id,
      envelopeId: row.envelope_id,
      note: row.note,
      occurredAt: row.occurred_at,
      isLocked:
        row.type === "expense" &&
        latestClosed !== null &&
        monthKeyOf(new Date(row.occurred_at)) <= latestClosed,
    }),
  );
}

/** Envelope ids for the Quick-add chips, best guess first. */
export async function getSuggestedEnvelopeIds(
  supabase: SessionClient,
  now: Date,
): Promise<string[]> {
  const rows = unwrap(
    await supabase
      .from("transactions")
      .select("envelope_id, occurred_at")
      .is("deleted_at", null)
      .not("envelope_id", "is", null)
      .order("occurred_at", { ascending: false })
      .limit(HISTORY_SIZE),
  );
  const history = rows.flatMap((row) =>
    row.envelope_id === null
      ? []
      : [{ envelopeId: row.envelope_id, occurredAt: new Date(row.occurred_at) }],
  );
  return rankEnvelopes(history, now);
}
