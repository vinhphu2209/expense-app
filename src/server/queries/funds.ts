import {
  type Envelope,
  type MonthKey,
  MonthKeySchema,
  toVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";
import { getActiveMonth } from "./months";
import { getEnvelopes } from "./reference";

import "server-only";

/** Active funds with their balance in the active month, including that month's contributions. */
export async function getFunds(
  supabase: SessionClient,
  now: Date,
): Promise<{ month: MonthKey; funds: { envelope: Envelope; balance: Vnd }[] }> {
  const month = await getActiveMonth(supabase, now);
  const [envelopes, balances] = await Promise.all([
    getEnvelopes(supabase),
    supabase.rpc("fn_fund_balances", { p_month: month }),
  ]);
  const byId = new Map(unwrap(balances).map((row) => [row.envelope_id, row.balance]));
  const funds = envelopes
    .filter((envelope) => envelope.isFund && !envelope.isArchived)
    .map((envelope) => ({ envelope, balance: toVnd(byId.get(envelope.id) ?? 0) }));
  return { month, funds };
}

export type FundMonth = {
  month: MonthKey;
  assigned: Vnd;
  spent: Vnd;
  moved: Vnd;
};

/** What went in and out of a fund per month up to `month`, newest first; later months are only plans. */
export async function getFundHistory(
  supabase: SessionClient,
  envelopeId: string,
  month: MonthKey,
): Promise<FundMonth[]> {
  const rows = unwrap(
    await supabase
      .from("v_envelope_month")
      .select("month, assigned, spent, moved")
      .eq("envelope_id", envelopeId)
      .lte("month", month)
      .order("month", { ascending: false })
      .limit(24),
  );
  return rows.map((row) => ({
    month: MonthKeySchema.parse(row.month),
    assigned: toVnd(row.assigned ?? ZERO_VND),
    spent: toVnd(row.spent ?? ZERO_VND),
    moved: toVnd(row.moved ?? ZERO_VND),
  }));
}
