"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  type CreateTransactionInput,
  CreateTransactionSchema,
  type EnvelopeState,
  monthKeyOf,
  type SplitBillInput,
  SplitBillSchema,
  toVnd,
  type UpdateTransactionInput,
  UpdateTransactionSchema,
} from "@/lib/domain";

import { fail, toErrorCode } from "../errors";
import { getEnvelopeAlerts } from "../queries/alerts";
import { getSession, type SessionClient } from "../session";
import {
  isSameBill,
  isSameEntry,
  SAVED_ROW_COLUMNS,
  toRow,
  type TransactionRow,
} from "../transaction-row";

import "server-only";

const UNIQUE_VIOLATION = "23505";

/**
 * Idempotent: sending the same `clientId` and entry again returns the row that already exists. When
 * an earlier try was saved with other values (its answer got lost), nothing changes and the result
 * is `already_saved`: the user decides what to do, so an entry is never overwritten silently.
 */
export async function createTransaction(
  input: CreateTransactionInput,
  expectedUserId?: string,
): Promise<ActionResult<{ id: string; alerts: EnvelopeState[] }>> {
  const parsed = CreateTransactionSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null || isSomebodyElse(session.userId, expectedUserId)) {
    return fail("unauthenticated");
  }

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
      .select(`id, ${SAVED_ROW_COLUMNS}`)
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
  return { ok: true, data: { id, alerts: await alertsAfter(session.supabase, [row]) } };
}

/**
 * Saves a bill as one expense per envelope: all of them or none. The first part uses the bill's id
 * as its client id, so sending the bill again is refused as a whole and then compared with what is
 * saved, like in `createTransaction`.
 */
export async function createSplit(
  input: SplitBillInput,
  expectedUserId?: string,
): Promise<ActionResult<{ alerts: EnvelopeState[] }>> {
  const parsed = SplitBillSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null || isSomebodyElse(session.userId, expectedUserId)) {
    return fail("unauthenticated");
  }
  const { supabase } = session;

  const { splitId, parts, ...shared } = parsed.data;
  const rows = parts.map((part) => toRow({ type: "expense", ...shared, ...part }));
  const created = await supabase.from("transactions").insert(
    rows.map((row, index) => ({
      ...row,
      source: "quickadd" as const,
      split_id: splitId,
      client_id: index === 0 ? splitId : crypto.randomUUID(),
    })),
  );
  if (created.error?.code === UNIQUE_VIOLATION) {
    const saved = await supabase
      .from("transactions")
      .select(SAVED_ROW_COLUMNS)
      .or(`split_id.eq.${splitId},client_id.eq.${splitId}`);
    if (saved.error) return fail(toErrorCode(saved.error));
    const old = saved.data.map((row) => ({ ...row, amount: toVnd(row.amount) }));
    if (!isSameBill(old, splitId, rows)) {
      revalidatePath("/", "layout");
      return fail("already_saved");
    }
  } else if (created.error) {
    return fail(toErrorCode(created.error));
  }
  revalidatePath("/", "layout");
  return { ok: true, data: { alerts: await alertsAfter(supabase, rows) } };
}

/** An entry that waited on the phone belongs to the user who made it (ADR-0024). */
function isSomebodyElse(userId: string, expectedUserId: string | undefined): boolean {
  return expectedUserId !== undefined && expectedUserId !== userId;
}

/** The entry is saved already, so a failed lookup only means that no alert is shown. */
async function alertsAfter(
  supabase: SessionClient,
  rows: readonly TransactionRow[],
): Promise<EnvelopeState[]> {
  const envelopeIds = rows.flatMap((row) => row.envelope_id ?? []);
  const [first] = rows;
  if (!first || envelopeIds.length === 0) return [];
  try {
    // The parts of a bill have the same date.
    return await getEnvelopeAlerts(supabase, envelopeIds, monthKeyOf(new Date(first.occurred_at)));
  } catch {
    return [];
  }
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
