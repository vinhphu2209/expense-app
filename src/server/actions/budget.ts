"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  assignedAmount,
  type CloseMonthInput,
  CloseMonthSchema,
  isCurrentOrNextMonth,
  type MonthKey,
  monthKeyOf,
  MonthKeySchema,
  planMonthClose,
  type SaveBudgetInput,
  SaveBudgetSchema,
} from "@/lib/domain";

import { fail, toResult } from "../errors";
import { ensureMonth, getMonthOverview, toCloseInput } from "../queries/months";
import { getEnvelopes } from "../queries/reference";
import { getSession } from "../session";

import "server-only";

export async function saveBudget(input: SaveBudgetInput): Promise<ActionResult> {
  const parsed = SaveBudgetSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { month, income, lines } = parsed.data;
  const { error } = await session.supabase.rpc("fn_save_budget", {
    p_month: month,
    p_income: income,
    p_lines: lines.map((line) => ({
      envelope_id: line.envelopeId,
      pct: line.pct,
      assigned_amount: assignedAmount(income, line),
      is_override: line.overrideAmount !== null,
    })),
  });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

/**
 * Creates the budget of the month on the page, copied from the month before. Does nothing when it
 * exists. The page may have been opened before midnight, so its month can be the current one by now.
 */
export async function planMonth(month: MonthKey): Promise<ActionResult> {
  const parsed = MonthKeySchema.safeParse(month);
  const now = new Date();
  if (!parsed.success || !isCurrentOrNextMonth(parsed.data, now)) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  // This month first: the next one copies its income and percentages.
  await ensureMonth(session.supabase, monthKeyOf(now));
  const { error } = await session.supabase.rpc("fn_create_month", { p_month: parsed.data });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

/**
 * Closes a month with the options the user chose. The numbers are worked out again here; when they
 * differ from the preview the user saw, nothing is saved.
 */
export async function closeMonth(input: CloseMonthInput): Promise<ActionResult> {
  const parsed = CloseMonthSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { month, surplus, overspend, expectedNet, expectedFunds } = parsed.data;
  // A month that has not started has no real spending yet.
  if (month > monthKeyOf(new Date())) return fail("invalid_input");
  // Overspending needs a choice: there is no hidden default (ADR-0018).
  if (expectedNet < 0 && overspend === null) return fail("invalid_input");
  const [overview, envelopes] = await Promise.all([
    getMonthOverview(session.supabase, month),
    getEnvelopes(session.supabase),
  ]);
  if (overview === null) return fail("not_found");
  if (overview.isClosed) return fail("month_already_closed");

  const plan = planMonthClose({
    ...toCloseInput(overview, envelopes),
    surplus,
    overspend,
  });
  const seen = new Map(expectedFunds.map((fund) => [fund.envelopeId, fund]));
  const isUnchanged =
    plan.net === expectedNet &&
    plan.funds.length === seen.size &&
    plan.funds.every((fund) => {
      const expected = seen.get(fund.envelopeId);
      // `change` also depends on the shares and targets, which may have been edited since.
      return expected?.before === fund.before && expected.change === fund.change;
    });
  if (!isUnchanged) return fail("month_changed");
  // The chosen funds do not have enough (ADR-0025).
  if (plan.uncovered > 0) return fail("invalid_input");

  const { error } = await session.supabase.rpc("fn_close_month", {
    p_month: month,
    p_expected_net: plan.net,
    p_changes: plan.funds.map((fund) => ({
      envelope_id: fund.envelopeId,
      before: fund.before,
      change: fund.change,
    })),
    p_unassigned: plan.unassigned,
    p_uncovered: plan.uncovered,
    p_carried_out: plan.carriedOut,
    p_surplus: surplus,
    // The generated types do not know that these two accept null.
    p_overspend: (overspend?.kind ?? null) as NonNullable<typeof overspend>["kind"],
    p_overspend_fund_id: (overspend?.kind === "one_fund" ? overspend.fundId : null) as string,
  });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

export async function reopenMonth(month: MonthKey): Promise<ActionResult> {
  const parsed = MonthKeySchema.safeParse(month);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { error } = await session.supabase.rpc("fn_reopen_month", { p_month: parsed.data });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}
