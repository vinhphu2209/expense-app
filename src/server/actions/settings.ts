"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, AlertPctSchema } from "@/lib/domain";

import { fail, toResult } from "../errors";
import { getSession } from "../session";

import "server-only";

/** Stores from which share of an envelope an expense shows an alert. */
export async function saveAlertPct(pct: number): Promise<ActionResult> {
  const parsed = AlertPctSchema.safeParse(pct);
  if (!parsed.success) return fail("invalid_input");
  const session = await getSession();
  if (session === null) return fail("unauthenticated");
  const { error } = await session.supabase
    .from("settings")
    .upsert({ overspend_alert_pct: parsed.data }, { onConflict: "user_id" });
  if (!error) revalidatePath("/", "layout");
  return toResult(error);
}
