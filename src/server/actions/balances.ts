"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  addVnd,
  fundBalance,
  type FundSettingsInput,
  FundSettingsInputSchema,
  negateVnd,
  type SetBalanceInput,
  SetBalanceSchema,
  subVnd,
  toVnd,
  ZERO_VND,
} from "@/lib/domain";

import { fail, toErrorCode, toResult } from "../errors";
import { getActiveMonth, getPlanned } from "../queries/months";
import { getSession } from "../session";

import "server-only";

/** Saves targets and pour percentages of the funds. */
export async function saveFundSettings(input: FundSettingsInput[]): Promise<ActionResult> {
  const parsed = z.array(FundSettingsInputSchema).max(100).safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const results = await Promise.all(
    parsed.data.map((fund) =>
      session.supabase
        .from("envelopes")
        .update({ target_amount: fund.targetAmount, pour_pct: fund.pourPct })
        .eq("id", fund.envelopeId)
        .eq("rollover", true),
    ),
  );
  revalidatePath("/", "layout");
  return toResult(results.find((result) => result.error)?.error ?? null);
}

/**
 * Brings a fund to a balance with a manual movement in the active month; history stays intact. The
 * balance is what is saved: contributions that are only planned come on top of it.
 */
export async function setFundBalance(input: SetBalanceInput): Promise<ActionResult> {
  const parsed = SetBalanceSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { id, balance } = parsed.data;
  const month = await getActiveMonth(session.supabase, new Date());
  const [funds, plans] = await Promise.all([
    session.supabase.rpc("fn_fund_balances", { p_month: month }),
    getPlanned(session.supabase, month),
  ]);
  if (funds.error) return fail(toErrorCode(funds.error));
  const fund = funds.data.find((row) => row.envelope_id === id);
  if (!fund) return fail("not_found");

  const { total, saved, planned } = fundBalance(toVnd(fund.balance), plans.get(id) ?? ZERO_VND);
  // The number on the screen was right: a plan that is partly used stays as it is.
  if (balance === saved) return { ok: true, data: null };
  const change = subVnd(addVnd(balance, planned), total);
  if (change === 0) return { ok: true, data: null };
  const { error } = await session.supabase.from("envelope_movements").insert({
    month,
    from_envelope_id: change < 0 ? id : null,
    to_envelope_id: change > 0 ? id : null,
    amount: change < 0 ? negateVnd(change) : change,
    reason: "manual",
  });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

/** Corrects an account so that its current balance is right, by changing its opening balance. */
export async function setAccountBalance(input: SetBalanceInput): Promise<ActionResult> {
  const parsed = SetBalanceSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { id, balance } = parsed.data;
  const [account, current] = await Promise.all([
    session.supabase.from("accounts").select("opening_balance").eq("id", id).maybeSingle(),
    session.supabase.from("v_account_balance").select("balance").eq("account_id", id).maybeSingle(),
  ]);
  const error = account.error ?? current.error;
  if (error) return fail(toErrorCode(error));
  if (account.data === null || current.data === null) return fail("not_found");

  const change = subVnd(balance, toVnd(current.data.balance ?? 0));
  const saved = await session.supabase
    .from("accounts")
    .update({ opening_balance: addVnd(toVnd(account.data.opening_balance), change) })
    .eq("id", id);
  if (!saved.error) revalidatePath("/", "layout");
  return toResult(saved.error);
}
