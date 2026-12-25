import {
  envelopeAlert,
  type EnvelopeState,
  type MonthKey,
  toVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

const DEFAULT_ALERT_PCT = 80;

export async function getAlertPct(supabase: SessionClient): Promise<number> {
  const rows = unwrap(await supabase.from("settings").select("overspend_alert_pct"));
  return rows[0]?.overspend_alert_pct ?? DEFAULT_ALERT_PCT;
}

/** The given envelopes that are nearly used up or below zero; none in a month without a budget. */
export async function getEnvelopeAlerts(
  supabase: SessionClient,
  envelopeIds: readonly string[],
  month: MonthKey,
): Promise<EnvelopeState[]> {
  const [budgets, rows, funds, pct] = await Promise.all([
    supabase.from("budget_months").select("id").eq("month", month),
    supabase
      .from("v_envelope_month")
      .select("envelope_id, assigned, spent, moved")
      .eq("month", month)
      .in("envelope_id", envelopeIds),
    // Regular envelopes have no row here.
    supabase.rpc("fn_fund_balances", { p_month: month }).in("envelope_id", envelopeIds),
    getAlertPct(supabase),
  ]);
  if (unwrap(budgets).length === 0) return [];
  const rowById = new Map(unwrap(rows).map((row) => [row.envelope_id, row]));
  const openingById = new Map(unwrap(funds).map((fund) => [fund.envelope_id, fund.opening]));
  const amount = (value: number | null | undefined): Vnd => toVnd(value ?? ZERO_VND);
  return envelopeIds.flatMap((envelopeId) => {
    const row = rowById.get(envelopeId);
    if (!row) return [];
    const use = {
      opening: amount(openingById.get(envelopeId)),
      assigned: amount(row.assigned),
      moved: amount(row.moved),
      spent: amount(row.spent),
    };
    const alert = envelopeAlert(use, pct);
    return alert ? [{ envelopeId, alert }] : [];
  });
}
