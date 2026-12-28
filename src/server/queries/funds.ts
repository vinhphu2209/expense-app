import {
  type Envelope,
  type FundBalance,
  fundBalance,
  type MonthKey,
  MonthKeySchema,
  toVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";
import { getActiveMonth, getPlanned } from "./months";
import { getEnvelopes } from "./reference";

import "server-only";

/** Active funds with what is saved and what is planned, up to the active month. */
export async function getFunds(
  supabase: SessionClient,
  now: Date,
): Promise<{ month: MonthKey; funds: { envelope: Envelope; balance: FundBalance }[] }> {
  const month = await getActiveMonth(supabase, now);
  const [envelopes, balances, planned] = await Promise.all([
    getEnvelopes(supabase),
    supabase.rpc("fn_fund_balances", { p_month: month }),
    getPlanned(supabase, month),
  ]);
  const byId = new Map(unwrap(balances).map((row) => [row.envelope_id, row.balance]));
  const funds = envelopes
    .filter((envelope) => envelope.isFund && !envelope.isArchived)
    .map((envelope) => ({
      envelope,
      balance: fundBalance(toVnd(byId.get(envelope.id) ?? 0), planned.get(envelope.id) ?? ZERO_VND),
    }));
  return { month, funds };
}

export type FundMonth = {
  month: MonthKey;
  assigned: Vnd;
  spent: Vnd;
  moved: Vnd;
  /** A contribution counts only when its month is closed. */
  isClosed: boolean;
};

/** What went in and out of a fund per month up to `month`, newest first; later months are only plans. */
export async function getFundHistory(
  supabase: SessionClient,
  envelopeId: string,
  month: MonthKey,
): Promise<FundMonth[]> {
  const [history, closed] = await Promise.all([
    supabase
      .from("v_envelope_month")
      .select("month, assigned, spent, moved")
      .eq("envelope_id", envelopeId)
      .lte("month", month)
      .order("month", { ascending: false })
      .limit(24),
    supabase.from("budget_months").select("month").not("closed_at", "is", null),
  ]);
  const closedMonths = new Set(unwrap(closed).map((row) => row.month));
  return unwrap(history).map((row) => ({
    month: MonthKeySchema.parse(row.month),
    assigned: toVnd(row.assigned ?? ZERO_VND),
    spent: toVnd(row.spent ?? ZERO_VND),
    moved: toVnd(row.moved ?? ZERO_VND),
    isClosed: closedMonths.has(row.month ?? ""),
  }));
}
