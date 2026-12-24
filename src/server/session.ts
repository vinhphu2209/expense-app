import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import "server-only";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Client and user id of the current session, or null when nobody is signed in. */
export async function getSession(): Promise<{ supabase: Client; userId: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data === null ? null : { supabase, userId: data.claims.sub };
}

/** For pages: like getSession(), but sends visitors without a session to the login page. */
export async function requireSession(): Promise<{ supabase: Client; userId: string }> {
  const session = await getSession();
  if (session === null) redirect("/login");
  return session;
}
