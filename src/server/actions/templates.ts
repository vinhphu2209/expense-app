"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, QuickTemplateSchema, type SaveTemplateInput } from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Creates or changes a template. Expenses saved from it stay as they are. */
export async function saveTemplate(input: SaveTemplateInput): Promise<ActionResult> {
  const parsed = QuickTemplateSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { id, label, amount, envelopeId, accountId } = parsed.data;
  const { error } = await session.supabase
    .from("quick_templates")
    .upsert({ id, label, amount, envelope_id: envelopeId, account_id: accountId });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

/** Deleting one that is already gone is fine: the result is the same. */
export async function deleteTemplate(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { error } = await session.supabase.from("quick_templates").delete().eq("id", id);
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}
