import {
  addVnd,
  type Envelope,
  type MonthCloseInput,
  type MonthKey,
  monthKeyOf,
  MonthKeySchema,
  type MonthOverview,
  MonthOverviewSchema,
  negateVnd,
  openDebt,
  type OverspendPreset,
  positiveVnd,
  type Repayment,
  type ShortfallOption,
  subVnd,
  type SurplusOption,
  toRegularResult,
  toVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** Creates the budget of a month from the previous one. Does nothing when it exists. */
export async function ensureMonth(supabase: SessionClient, month: MonthKey): Promise<void> {
  const { error } = await supabase.rpc("fn_create_month", { p_month: month });
  // A month before a closed one stays without a budget (plan §3.5).
  if (error && error.message !== "next_month_closed") unwrap({ data: null, error });
}

/** The oldest month that is still open: the next one to close. Null when every month is closed. */
export async function getMonthToClose(supabase: SessionClient): Promise<MonthKey | null> {
  const rows = unwrap(
    await supabase
      .from("budget_months")
      .select("month")
      .is("closed_at", null)
      .order("month")
      .limit(1),
  );
  return rows[0] ? MonthKeySchema.parse(rows[0].month) : null;
}

/** The month that new budget work goes to: this month, or the next open one when it is closed. */
export async function getActiveMonth(supabase: SessionClient, now: Date): Promise<MonthKey> {
  const current = monthKeyOf(now);
  await ensureMonth(supabase, current);
  const open = await getMonthToClose(supabase);
  return open !== null && open > current ? open : current;
}

/**
 * What every envelope is planned to get in the months up to `month` that are not closed. For a fund
 * these contributions are not made yet (ADR-0027).
 */
export async function getPlanned(
  supabase: SessionClient,
  month: MonthKey,
): Promise<Map<string, Vnd>> {
  const months = unwrap(
    await supabase
      .from("budget_months")
      .select("budget_lines(envelope_id, assigned_amount)")
      .is("closed_at", null)
      .lte("month", month),
  );
  const planned = new Map<string, Vnd>();
  for (const line of months.flatMap((row) => row.budget_lines)) {
    const before = planned.get(line.envelope_id) ?? ZERO_VND;
    planned.set(line.envelope_id, addVnd(before, toVnd(line.assigned_amount)));
  }
  return planned;
}

/** Budget, spending and balances of a month; null when the month has no budget. */
export async function getMonthOverview(
  supabase: SessionClient,
  month: MonthKey,
): Promise<MonthOverview | null> {
  const [monthRows, laterClosed, numbers, funds, planned] = await Promise.all([
    supabase
      .from("budget_months")
      .select("id, income_planned, carried_in, closed_at, closed_net, closed_uncovered")
      .eq("month", month),
    supabase
      .from("budget_months")
      .select("month")
      .gt("month", month)
      .not("closed_at", "is", null)
      .limit(1),
    supabase
      .from("v_envelope_month")
      .select("envelope_id, assigned, spent, moved")
      .eq("month", month),
    supabase.rpc("fn_fund_balances", { p_month: month }),
    getPlanned(supabase, month),
  ]);
  const budget = unwrap(monthRows)[0];
  if (!budget) return null;

  const lines = unwrap(
    await supabase
      .from("budget_lines")
      .select("envelope_id, pct, is_override")
      .eq("budget_month_id", budget.id),
  );
  const lineById = new Map(lines.map((line) => [line.envelope_id, line]));
  const numbersById = new Map(unwrap(numbers).map((row) => [row.envelope_id, row]));
  const balanceById = new Map(unwrap(funds).map((row) => [row.envelope_id, row.balance]));
  const ids = new Set([...lineById.keys(), ...numbersById.keys(), ...balanceById.keys()]);

  return MonthOverviewSchema.parse({
    month,
    income: budget.income_planned,
    carriedIn: budget.carried_in,
    isClosed: budget.closed_at !== null,
    closedNet: budget.closed_net,
    closedUncovered: budget.closed_uncovered,
    canReopen: budget.closed_at !== null && unwrap(laterClosed).length === 0,
    lines: [...ids].map((envelopeId) => {
      const line = lineById.get(envelopeId ?? "");
      const row = numbersById.get(envelopeId);
      const assigned = toVnd(row?.assigned ?? 0);
      const spent = toVnd(row?.spent ?? 0);
      const moved = toVnd(row?.moved ?? 0);
      return {
        envelopeId,
        pct: line?.pct ?? 0,
        isOverride: line?.is_override ?? false,
        assigned,
        spent,
        moved,
        available: balanceById.get(envelopeId ?? "") ?? addVnd(subVnd(assigned, spent), moved),
        planned: balanceById.has(envelopeId ?? "") ? (planned.get(envelopeId ?? "") ?? 0) : 0,
      };
    }),
  });
}

/** Input of planMonthClose(), shared by the preview and the real close. */
export function toCloseInput(
  overview: MonthOverview,
  envelopes: readonly Envelope[],
  repayments: readonly Repayment[],
): Pick<MonthCloseInput, "regular" | "funds" | "carriedIn"> {
  const envelopeById = new Map(envelopes.map((envelope) => [envelope.id, envelope]));
  const isFund = (id: string) => envelopeById.get(id)?.isFund === true;
  return {
    carriedIn: overview.carriedIn,
    regular: overview.lines.filter((line) => !isFund(line.envelopeId)).map(toRegularResult),
    funds: overview.lines.flatMap((line) => {
      const envelope = envelopeById.get(line.envelopeId);
      if (!envelope?.isFund) return [];
      return {
        envelopeId: envelope.id,
        balance: line.available,
        // What a repayment plan pays back is not refilled as well.
        shortfall: openDebt(
          {
            fundId: envelope.id,
            coveredId: null,
            owed: positiveVnd(negateVnd(line.available)),
          },
          repayments,
          overview.month,
        ),
        targetAmount: envelope.targetAmount,
        // An archived fund has no share and gives nothing. Only a shortfall can still be refilled.
        pourPct: envelope.isArchived ? 0 : envelope.pourPct,
      };
    }),
  };
}

export type CloseDefaults = {
  surplus: SurplusOption;
  shortfall: ShortfallOption;
  overspend: OverspendPreset | null;
};

/** The choices of the last month close, preselected next time (plan §3.5). */
export async function getCloseDefaults(supabase: SessionClient): Promise<CloseDefaults> {
  const rows = unwrap(
    await supabase
      .from("settings")
      .select("close_surplus, close_shortfall, close_overspend, close_overspend_fund_id"),
  );
  const row = rows[0];
  return {
    surplus: row?.close_surplus ?? "keep_pouring",
    shortfall: row?.close_shortfall ?? "by_percentage",
    overspend: toOverspend(row?.close_overspend ?? null, row?.close_overspend_fund_id ?? null),
  };
}

/** After a combination nothing is preselected, nor for `leave`, from before ADR-0025. */
function toOverspend(
  kind: OverspendPreset["kind"] | "leave" | "combined" | null,
  fundId: string | null,
): OverspendPreset | null {
  if (kind === null || kind === "leave" || kind === "combined") return null;
  if (kind !== "one_fund") return { kind };
  return fundId ? { kind, fundId } : null;
}

/**
 * Number of expenses without an envelope before the end of a month. They block its close, which also
 * freezes every earlier month.
 */
export async function countPending(supabase: SessionClient, end: string): Promise<number> {
  const { count, error } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
    .is("deleted_at", null)
    .lt("occurred_at", end);
  if (error) unwrap({ data: null, error });
  return count ?? 0;
}
