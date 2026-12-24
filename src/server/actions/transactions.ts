"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  type CreateTransactionInput,
  CreateTransactionSchema,
  toVnd,
  type UpdateTransactionInput,
  UpdateTransactionSchema,
} from "@/lib/domain";

import { fail, toErrorCode } from "../errors";
import { getSession } from "../session";
import { isSameEntry, toRow, type TransactionRow } from "../transaction-row";

import "server-only";

/**
 * Idempotent: sending the same `clientId` and entry again returns the row that already exists. When
 * an earlier try was saved with other values (its answer got lost), nothing changes and the result
 * is `already_saved`: the user decides what to do, so an entry is never overwritten silently.
 */
export async function createTransaction(
  input: CreateTransactionInput,
): Promise<ActionResult<{ id: string }>> {
  const parsed = CreateTransactionSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { clientId, source, fields } = parsed.data;
  const row = toRow(fields);
  const created = await session.supabase
    .from("transactions")
    .upsert(
      { ...row, client_id: clientId, source },
      { onConflict: "user_id,client_id", ignoreDuplicates: true },
    )
    .select("id");
  if (created.error) return fail(toErrorCode(created.error));
  let id = created.data[0]?.id;

  if (id === undefined) {
    const saved = await session.supabase
      .from("transactions")
      .select(
        "id, type, amount, account_id, to_account_id, envelope_id, note, occurred_at, deleted_at",
      )
      .eq("client_id", clientId)
      .single();
    if (saved.error) return fail(toErrorCode(saved.error));
    if (!isSameEntry({ ...saved.data, amount: toVnd(saved.data.amount) }, row)) {
      revalidatePath("/", "layout");
      return fail("already_saved");
    }
    id = saved.data.id;
  }
  revalidatePath("/", "layout");
  return { ok: true, data: { id } };
}

/** The database keeps the previous version in `audit_log` (plan §3.7). */
export async function updateTransaction(input: UpdateTransactionInput): Promise<ActionResult> {
  const parsed = UpdateTransactionSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  return change(parsed.data.id, toRow(parsed.data.fields));
}

/** Soft delete: the row stays in the database (plan §3.7). */
export async function deleteTransaction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("invalid_input");
  return change(id, { deleted_at: new Date().toISOString() });
}

async function change(
  id: string,
  values: TransactionRow | { deleted_at: string },
): Promise<ActionResult> {
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { data, error } = await session.supabase
    .from("transactions")
    .update(values)
    .eq("id", id)
    .is("deleted_at", null)
    .select("id");
  if (error) return fail(toErrorCode(error));
  if (data.length === 0) return fail("not_found");
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}
