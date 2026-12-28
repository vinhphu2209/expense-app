import {
  type Cover,
  type EnvelopeTransfer,
  listCovers,
  type MonthKey,
  type Repayment,
  RepaymentSchema,
  toVnd,
  type Vnd,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** What envelopes gave each other by hand in a month, without installments. */
export async function getCovers(supabase: SessionClient, month: MonthKey): Promise<Cover[]> {
  const rows = unwrap(
    await supabase
      .from("envelope_movements")
      .select("from_envelope_id, to_envelope_id, amount")
      .eq("month", month)
      .eq("reason", "manual")
      .is("repayment_id", null)
      .not("from_envelope_id", "is", null)
      .not("to_envelope_id", "is", null)
      .order("created_at"),
  );
  return listCovers(
    rows.map((row) => ({
      fromId: row.from_envelope_id ?? "",
      toId: row.to_envelope_id ?? "",
      amount: toVnd(row.amount),
    })),
  );
}

/**
 * Everything envelopes gave each other in a month, installments included. Movements with one side
 * only are left out: setting a fund balance, a budget cut and the month close.
 */
export async function getTransfers(
  supabase: SessionClient,
  month: MonthKey,
): Promise<EnvelopeTransfer[]> {
  const rows = unwrap(
    await supabase
      .from("envelope_movements")
      .select("from_envelope_id, to_envelope_id, amount")
      .eq("month", month)
      .not("from_envelope_id", "is", null)
      .not("to_envelope_id", "is", null),
  );
  return rows.map((row) => ({
    fromId: row.from_envelope_id ?? "",
    toId: row.to_envelope_id ?? "",
    amount: toVnd(row.amount),
  }));
}

/** What each fund can give without a later month going below zero. */
export async function getFundAvailable(
  supabase: SessionClient,
  month: MonthKey,
): Promise<Map<string, Vnd>> {
  const rows = unwrap(await supabase.rpc("fn_fund_available", { p_month: month }));
  return new Map(rows.map((row) => [row.envelope_id, toVnd(row.available)]));
}

/** Every plan with what it has paid, stopped and finished ones included. */
export async function getRepayments(
  supabase: SessionClient,
  month: MonthKey,
): Promise<Repayment[]> {
  const rows = unwrap(
    await supabase.rpc("fn_repayments", { p_month: month }).order("first_month").order("id"),
  );
  return rows.map((row) =>
    RepaymentSchema.parse({
      id: row.id,
      payerId: row.payer_envelope_id,
      fundId: row.fund_id,
      coveredId: row.covered_envelope_id,
      closedMonth: row.closed_month,
      total: row.total,
      monthly: row.monthly,
      paid: row.paid,
      paidLater: row.paid_later,
      firstMonth: row.first_month,
      isStopped: row.stopped_at !== null,
    }),
  );
}
