"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  assignedAmount,
  assignedPct,
  type CloseMonthInput,
  CloseMonthSchema,
  isCurrentOrNextMonth,
  isReadyToClose,
  type MonthKey,
  monthKeyOf,
  MonthKeySchema,
  negateVnd,
  planMonthClose,
  presetOf,
  type SaveBudgetInput,
  SaveBudgetSchema,
} from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getRepayments } from "../queries/cover";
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
      pct: assignedPct(income, line),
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

  const { month, surplus, shortfall, overspend, choice, expectedNet, expectedFunds } = parsed.data;
  // A month that has not started has no real spending yet.
  if (month > monthKeyOf(new Date())) return fail("invalid_input");
  const [overview, envelopes, repayments] = await Promise.all([
    getMonthOverview(session.supabase, month),
    getEnvelopes(session.supabase),
    getRepayments(session.supabase, month),
  ]);
  if (overview === null) return fail("not_found");
  if (overview.isClosed) return fail("month_already_closed");

  const numbers = toCloseInput(overview, envelopes, repayments);
  const plan = planMonthClose({ ...numbers, surplus, shortfall, overspend });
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
  // The parts do not cover the overspending exactly (ADR-0025, ADR-0026).
  if (!isReadyToClose(plan)) return fail("invalid_input");

  const shared = {
    p_month: month,
    p_expected_net: plan.net,
    p_changes: plan.funds.map((fund) => ({
      envelope_id: fund.envelopeId,
      before: fund.before,
      change: fund.change,
    })),
    p_carried_out: plan.carriedOut,
    p_surplus: surplus,
  };
  // The generated types do not know that these arguments accept null.
  const none = null as unknown as string;
  const preset = presetOf(choice, overspend, negateVnd(plan.net), numbers.funds);
  const { error } =
    plan.net < 0
      ? await session.supabase.rpc("fn_close_month_with_parts", {
          ...shared,
          p_overspend: preset?.kind ?? "combined",
          p_overspend_fund_id: preset?.kind === "one_fund" ? preset.fundId : none,
          p_cuts: plan.cuts.map((cut) => ({ envelope_id: cut.envelopeId, amount: cut.amount })),
          p_loans: plan.loans.map((loan) => ({
            fund_id: loan.fundId,
            payer_id: loan.payerId,
            amount: loan.amount,
            monthly: loan.monthly,
          })),
        })
      : await session.supabase.rpc("fn_close_month", {
          ...shared,
          p_unassigned: plan.unassigned,
          p_uncovered: plan.uncovered,
          p_shortfall: shortfall,
          p_overspend: none as "combined",
          p_overspend_fund_id: none,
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
