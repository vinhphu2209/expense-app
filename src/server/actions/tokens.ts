"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, TokenLabelSchema } from "@/lib/domain";

import { hashApiToken, newApiToken } from "../api-token";
import { fail, toErrorCode, toResult } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Creates a token and returns it. This is the only time that anyone can see it. */
export async function createToken(label: string): Promise<ActionResult<{ token: string }>> {
  const parsed = TokenLabelSchema.safeParse(label);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const token = newApiToken();
  const { error } = await session.supabase
    .from("api_tokens")
    .insert({ label: parsed.data, token_hash: hashApiToken(token) });
  if (error) return fail(toErrorCode(error));
  revalidatePath("/settings");
  return { ok: true, data: { token } };
}

/** Revoking one that is already revoked is fine: the result is the same. */
export async function revokeToken(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { error } = await session.supabase
    .from("api_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("revoked_at", null);
  if (!error) revalidatePath("/settings");
  return toResult(error);
}
