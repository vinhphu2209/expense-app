import {
  addMonths,
  type Bill,
  BILL_LOOKBACK_MONTHS,
  type BillPayment,
  BillPaymentSchema,
  BillSchema,
  type MonthKey,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** Bills that are not stopped, with the payments listDueBills() needs. */
export async function getBills(
  supabase: SessionClient,
  month: MonthKey,
): Promise<{ bills: Bill[]; payments: BillPayment[] }> {
  const [bills, payments] = await Promise.all([
    supabase
      .from("recurring_bills")
      .select(
        "id, name, account_id, envelope_id, to_account_id, expected_amount, due_day, first_month, last_month",
      )
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("transactions")
      .select("id, bill_id, bill_month, amount, occurred_at")
      .is("deleted_at", null)
      .not("bill_id", "is", null)
      .gte("bill_month", addMonths(month, -BILL_LOOKBACK_MONTHS))
      .order("bill_month", { ascending: false }),
  ]);
  return {
    bills: unwrap(bills).map((row) =>
      BillSchema.parse({
        id: row.id,
        name: row.name,
        accountId: row.account_id,
        envelopeId: row.envelope_id,
        toAccountId: row.to_account_id,
        expectedAmount: row.expected_amount,
        dueDay: row.due_day,
        firstMonth: row.first_month,
        lastMonth: row.last_month,
      }),
    ),
    payments: unwrap(payments).map((row) =>
      BillPaymentSchema.parse({
        transactionId: row.id,
        billId: row.bill_id,
        month: row.bill_month,
        amount: row.amount,
        occurredAt: row.occurred_at,
      }),
    ),
  };
}
