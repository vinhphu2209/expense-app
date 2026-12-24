"use server";

import { redirect } from "next/navigation";

import { type ActionResult, SignInSchema } from "@/lib/domain";
import { createClient } from "@/lib/supabase/server";

import "server-only";

/** Signs in with email and password (ADR-0020) and sets up the data of a new user. */
export async function signIn(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = SignInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, error: { code: "invalid_input" } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const isWrong = error.code === "invalid_credentials";
    return { ok: false, error: { code: isWrong ? "invalid_credentials" : "unexpected" } };
  }

  // Idempotent: does nothing after the first sign-in.
  const { error: setupError } = await supabase.rpc("fn_initialize_user");
  if (setupError) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, error: { code: "unexpected" } };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
