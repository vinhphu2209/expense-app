"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  negateVnd,
  resetFundChange,
  startOverIncome,
  type StartOverInput,
  StartOverSchema,
} from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getStartOver } from "../queries/start-over";
import { getSession } from "../session";
import { setAccountBalance } from "./balances";
import { saveBudget } from "./budget";

import "server-only";

/**
 * Starts the active month over (ADR-0029): sets its income, the fund balances and the accounts. The
 * history stays. Every step sets a value instead of adding one, so after a failure it can simply be
 * sent again.
 */
export async function startOver(input: StartOverInput): Promise<ActionResult> {
  const parsed = StartOverSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { month, assets, debts, funds, expectedIncome } = parsed.data;
  const data = await getStartOver(session.supabase, new Date());
  if (data.openMonth !== null) return fail("previous_month_open");
  if (data.pending > 0) return fail("pending_transactions");

  const idsOf = (type: "asset" | "liability") =>
    data.accounts.filter((account) => account.type === type).map((account) => account.id);
  const income = startOverIncome(parsed.data, data.used);
  const isUnchanged =
    month === data.month &&
    income === expectedIncome &&
    hasExactly(assets, idsOf("asset")) &&
    hasExactly(debts, idsOf("liability")) &&
    hasExactly(
      funds,
      data.funds.map(({ envelope }) => envelope.id),
    );
  if (!isUnchanged) return fail("month_changed");
  if (income < 0) return fail("invalid_input");

  // The percentages stay: the user divides the new income on the budget page afterwards.
  const active = new Set(data.envelopes.filter((e) => !e.isArchived).map((e) => e.id));
  const budget = await saveBudget({
    month,
    income,
    lines: data.lines
      .filter((line) => active.has(line.envelopeId))
      .map(({ envelopeId, pct, isOverride, assigned }) => ({
        envelopeId,
        pct,
        overrideAmount: isOverride ? assigned : null,
      })),
  });
  if (!budget.ok) return budget;

  // Worked out from the plan before the new income: the plan is not part of the change.
  const lineById = new Map(data.funds.map(({ envelope, line }) => [envelope.id, line]));
  const movements = funds.flatMap(({ id, amount }) => {
    const line = lineById.get(id);
    const change = line ? resetFundChange(line, amount) : 0;
    if (change === 0) return [];
    return {
      month,
      from_envelope_id: change < 0 ? id : null,
      to_envelope_id: change > 0 ? id : null,
      amount: change < 0 ? negateVnd(change) : change,
      reason: "manual" as const,
    };
  });
  if (movements.length > 0) {
    const { error } = await session.supabase.from("envelope_movements").insert(movements);
    if (error) return toResult(error);
  }

  const balances = [
    ...assets.map(({ id, amount }) => ({ id, balance: amount })),
    ...debts.map(({ id, amount }) => ({ id, balance: negateVnd(amount) })),
  ];
  const results = await Promise.all(balances.map((balance) => setAccountBalance(balance)));
  revalidatePath("/", "layout");
  return results.find((result) => !result.ok) ?? { ok: true, data: null };
}

function hasExactly(items: readonly { id: string }[], ids: readonly string[]): boolean {
  const given = new Set(items.map((item) => item.id));
  return (
    given.size === items.length && given.size === ids.length && ids.every((id) => given.has(id))
  );
}
