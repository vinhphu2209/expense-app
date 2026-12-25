"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  type CoverEnvelopeInput,
  CoverEnvelopeSchema,
  type UndoCoverInput,
  UndoCoverSchema,
} from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Moves budget into an envelope below zero. The database checks the balances again. */
export async function coverEnvelope(input: CoverEnvelopeInput): Promise<ActionResult> {
  const parsed = CoverEnvelopeSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { month, envelopeId, short, sources } = parsed.data;
  const { error } = await session.supabase.rpc("fn_cover_envelope", {
    p_month: month,
    p_envelope_id: envelopeId,
    p_short: short,
    p_sources: sources.map((source) => ({
      envelope_id: source.envelopeId,
      amount: source.amount,
    })),
  });
  // Also after an error: the numbers on the screen may be old.
  revalidatePath("/", "layout");
  return toResult(error);
}

export async function undoCover(input: UndoCoverInput): Promise<ActionResult> {
  const parsed = UndoCoverSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { month, fromId, toId, amount } = parsed.data;
  const { error } = await session.supabase.rpc("fn_undo_cover", {
    p_month: month,
    p_from_envelope_id: fromId,
    p_to_envelope_id: toId,
    p_amount: amount,
  });
  revalidatePath("/", "layout");
  return toResult(error);
}
