import { type Cover, listCovers, type MonthKey, toVnd, type Vnd } from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** What envelopes gave each other by hand in a month. */
export async function getCovers(supabase: SessionClient, month: MonthKey): Promise<Cover[]> {
  const rows = unwrap(
    await supabase
      .from("envelope_movements")
      .select("from_envelope_id, to_envelope_id, amount")
      .eq("month", month)
      .eq("reason", "manual")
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

/** What each fund can give without a later month going below zero. */
export async function getFundAvailable(
  supabase: SessionClient,
  month: MonthKey,
): Promise<Map<string, Vnd>> {
  const rows = unwrap(await supabase.rpc("fn_fund_available", { p_month: month }));
  return new Map(rows.map((row) => [row.envelope_id, toVnd(row.available)]));
}
