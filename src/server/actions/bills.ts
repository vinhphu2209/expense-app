"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  type ActionResult,
  BillSchema,
  type ErrorCode,
  type PayBillInput,
  PayBillSchema,
  type SaveBillInput,
} from "@/lib/domain";

import { fail, toErrorCode, toResult } from "../errors";
import { getSession, type SessionClient } from "../session";

import "server-only";

/** A debt is paid from an account that holds money to an account that is a debt (ADR-0003). */
async function checkDebtAccounts(
  supabase: SessionClient,
  accountId: string,
  toAccountId: string | null,
): Promise<ErrorCode | null> {
  if (toAccountId === null) return null;
  const { data, error } = await supabase
    .from("accounts")
    .select("id, type")
    .in("id", [accountId, toAccountId]);
  if (error) return toErrorCode(error);
  const typeOf = (id: string) => data.find((account) => account.id === id)?.type;
  return typeOf(accountId) === "asset" && typeOf(toAccountId) === "liability"
    ? null
    : "invalid_input";
}

/** Creates or changes a bill. Payments that were already made stay as they are. */
export async function saveBill(input: SaveBillInput): Promise<ActionResult> {
  const parsed = BillSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const bill = parsed.data;
  const problem = await checkDebtAccounts(session.supabase, bill.accountId, bill.toAccountId);
  if (problem) return fail(problem);
  const { error } = await session.supabase.from("recurring_bills").upsert({
    id: bill.id,
    name: bill.name,
    account_id: bill.accountId,
    envelope_id: bill.envelopeId,
    to_account_id: bill.toAccountId,
    expected_amount: bill.expectedAmount,
    due_day: bill.dueDay,
    first_month: bill.firstMonth,
    last_month: bill.lastMonth,
  });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}

/** Stops a bill: it is no longer listed, and its payments stay. */
export async function stopBill(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { data, error } = await session.supabase
    .from("recurring_bills")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return fail(toErrorCode(error));
  if (data.length === 0) return fail("not_found");
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/**
 * Pays a bill for a month: one insert creates the expense or transfer and marks the bill as paid.
 * The database allows one payment per bill and month, so a repeated request cannot pay twice.
 */
export async function payBill(input: PayBillInput): Promise<ActionResult> {
  const parsed = PayBillSchema.safeParse(input);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");

  const { billId, month, amount, accountId, occurredAt } = parsed.data;
  const bill = await session.supabase
    .from("recurring_bills")
    .select("name, envelope_id, to_account_id, first_month, last_month")
    .eq("id", billId)
    .is("archived_at", null)
    .maybeSingle();
  if (bill.error) return fail(toErrorCode(bill.error));
  if (bill.data === null) return fail("not_found");
  const { first_month: firstMonth, last_month: lastMonth, to_account_id: toAccountId } = bill.data;
  // The bill may have been changed elsewhere: such a payment would never show up in the list.
  if (month < firstMonth || (lastMonth !== null && month > lastMonth)) return fail("invalid_input");
  const problem = await checkDebtAccounts(session.supabase, accountId, toAccountId);
  if (problem) return fail(problem);

  const { error } = await session.supabase.from("transactions").insert({
    type: toAccountId === null ? "expense" : "transfer",
    amount,
    account_id: accountId,
    to_account_id: toAccountId,
    envelope_id: bill.data.envelope_id,
    note: bill.data.name,
    occurred_at: occurredAt,
    source: "manual",
    client_id: randomUUID(),
    bill_id: billId,
    bill_month: month,
  });
  const result = toResult(error);
  // After a lost answer the bill is already paid: show it.
  if (result.ok || result.error.code === "bill_already_paid") revalidatePath("/", "layout");
  return result;
}
