import type { PostgrestError } from "@supabase/supabase-js";

import { type ActionResult, ERROR_CODES, type ErrorCode } from "@/lib/domain";

import "server-only";

/** Database functions raise the error code as the message; constraint errors mean wrong input. */
export function toErrorCode(error: Pick<PostgrestError, "code" | "message">): ErrorCode {
  const known = ERROR_CODES.find((code) => code === error.message);
  if (known) return known;
  // One payment per bill and month.
  if (error.message.includes("uq_transactions_user_id_bill_id_bill_month")) {
    return "bill_already_paid";
  }
  // An answer without a body, such as to a HEAD request, has no code at all.
  const code = (error.code as string | undefined) ?? "";
  if (code.startsWith("23") || code.startsWith("22")) return "invalid_input";
  if (code === "PGRST301" || code === "PGRST303") return "unauthenticated";
  // The code only: messages and details can contain the user's data.
  console.error("Unexpected database error", code);
  return "unexpected";
}

export function fail(code: ErrorCode): { ok: false; error: { code: ErrorCode } } {
  return { ok: false, error: { code } };
}

/** Result of a write that returns nothing. */
export function toResult(error: PostgrestError | null): ActionResult {
  return error ? fail(toErrorCode(error)) : { ok: true, data: null };
}

/** For queries: a failed read is not expected, so it goes to the error screen. */
export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw new Error(`Query failed: ${toErrorCode(result.error)}`);
  if (result.data === null) throw new Error("Query returned nothing");
  return result.data;
}
