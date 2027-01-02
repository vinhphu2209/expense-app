"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  type ErrorCode,
  negateVnd,
  startOverIncome,
  type StartOverInput,
  StartOverSchema,
} from "@/lib/domain";

import { toBudgetLines } from "../budget-lines";
import { fail, toErrorCode } from "../errors";
import { getStartOver } from "../queries/start-over";
import { getSession } from "../session";

import "server-only";

/**
 * Starts the active month over (ADR-0029): sets its income, the fund balances and the accounts
 * together. The history stays.
 */
export async function startOver(input: StartOverInput): Promise<ActionResult> {
  const parsed = StartOverSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { month, assets, debts, funds, expectedIncome } = parsed.data;
  const data = await getStartOver(session.supabase, new Date());
  const income = startOverIncome(parsed.data, data.used);
  if (month !== data.month || income !== expectedIncome) return refuse("month_changed");
  if (income < 0) return fail("invalid_input");

  const archived = new Set(data.envelopes.filter((e) => e.isArchived).map((e) => e.id));
  // The percentages stay: the user divides the new income on the budget page afterwards. The budget
  // page does not show archived envelopes, so a budget that is left there is taken out.
  const lines = data.lines
    .filter((line) => !archived.has(line.envelopeId) || line.assigned > 0)
    .map(({ envelopeId, pct, isOverride, assigned }) =>
      archived.has(envelopeId)
        ? { envelopeId, pct: 0, overrideAmount: null }
        : { envelopeId, pct, overrideAmount: isOverride ? assigned : null },
    );
  // The database checks the rest again and saves everything or nothing.
  const { error } = await session.supabase.rpc("fn_start_over", {
    p_month: month,
    p_expected_net: data.net,
    p_income: income,
    p_lines: toBudgetLines(income, lines),
    p_funds: funds.map(({ id, before, amount }) => ({ envelope_id: id, before, saved: amount })),
    p_accounts: [
      ...assets.map(({ id, before, amount }) => ({ account_id: id, before, balance: amount })),
      ...debts.map(({ id, before, amount }) => ({
        account_id: id,
        before,
        balance: negateVnd(amount),
      })),
    ],
  });
  if (error) return refuse(toErrorCode(error));
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/** Also loads the screen again, so that the user sees what changed. */
function refuse(code: ErrorCode): ReturnType<typeof fail> {
  revalidatePath("/", "layout");
  return fail(code);
}
