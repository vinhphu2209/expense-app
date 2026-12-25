"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  monthKeyOf,
  type StartRepaymentInput,
  StartRepaymentSchema,
} from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Pays a shortfall back every month from next month on. A repeated request changes nothing. */
export async function startRepayment(input: StartRepaymentInput): Promise<ActionResult> {
  const parsed = StartRepaymentSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { id, month, payerId, fundId, coveredId, total, monthly } = parsed.data;
  const { error } = await session.supabase.rpc("fn_start_repayment", {
    p_id: id,
    p_month: month,
    p_payer_envelope_id: payerId,
    p_fund_id: fundId,
    // The generated type leaves out that this argument may be null.
    p_covered_envelope_id: coveredId as string,
    p_total: total,
    p_monthly: monthly,
  });
  revalidatePath("/", "layout");
  return toResult(error);
}

/** Stops a plan. Installments up to this month stay. */
export async function stopRepayment(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { error } = await session.supabase.rpc("fn_stop_repayment", {
    p_id: id,
    p_month: monthKeyOf(new Date()),
  });
  revalidatePath("/", "layout");
  return toResult(error);
}
