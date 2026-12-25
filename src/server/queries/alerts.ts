import {
  type EnvelopeAlert,
  envelopeAlert,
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

/** State of an envelope in a month after an expense; null when all is well or nothing is planned. */
export async function getEnvelopeAlert(
  supabase: SessionClient,
  envelopeId: string,
  month: MonthKey,
): Promise<EnvelopeAlert | null> {
  const [budgets, rows, funds, pct] = await Promise.all([
    supabase.from("budget_months").select("id").eq("month", month),
    supabase
      .from("v_envelope_month")
      .select("assigned, spent, moved")
      .eq("month", month)
      .eq("envelope_id", envelopeId),
    // A regular envelope has no row here.
    supabase.rpc("fn_fund_balances", { p_month: month }).eq("envelope_id", envelopeId),
    getAlertPct(supabase),
  ]);
  const row = unwrap(rows)[0];
  if (unwrap(budgets).length === 0 || !row) return null;
  const amount = (value: number | null | undefined): Vnd => toVnd(value ?? ZERO_VND);
  return envelopeAlert(
    {
      opening: amount(unwrap(funds)[0]?.opening),
      assigned: amount(row.assigned),
      moved: amount(row.moved),
      spent: amount(row.spent),
    },
    pct,
  );
}
