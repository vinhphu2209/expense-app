"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  type CreateTransactionInput,
  CreateTransactionSchema,
  type TransactionFieldsSchema,
  type UpdateTransactionInput,
  UpdateTransactionSchema,
} from "@/lib/domain";

import { fail, toErrorCode } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Every column is set, so changing the type also clears what the new type does not use. */
function toRow(fields: z.output<typeof TransactionFieldsSchema>) {
  return {
    type: fields.type,
    amount: fields.amount,
    account_id: fields.accountId,
    to_account_id: fields.type === "transfer" ? fields.toAccountId : null,
    envelope_id: fields.type === "expense" ? fields.envelopeId : null,
    note: fields.note,
    occurred_at: fields.occurredAt,
    status: "confirmed" as const,
  };
}

/**
 * Idempotent: sending the same `clientId` again returns the row that already exists. When the user
 * changed something before trying again, the saved row gets the new values.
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
      .select("id, type, amount, account_id, to_account_id, envelope_id, note")
      .eq("client_id", clientId)
      .single();
    if (saved.error) return fail(toErrorCode(saved.error));
    id = saved.data.id;
    // The time is left out: it is "now" again on every try.
    const isSame =
      saved.data.type === row.type &&
      saved.data.amount === row.amount &&
      saved.data.account_id === row.account_id &&
      saved.data.to_account_id === row.to_account_id &&
      saved.data.envelope_id === row.envelope_id &&
      saved.data.note === row.note;
    if (!isSame) {
      const changed = await change(id, row);
      if (!changed.ok) return changed;
    }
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
  values: ReturnType<typeof toRow> | { deleted_at: string },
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
