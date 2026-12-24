import { redirect } from "next/navigation";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

import "server-only";

export type SessionClient = Awaited<ReturnType<typeof createClient>>;

/** Client and user id of the current session, or null when nobody is signed in. */
export async function getSession(): Promise<{ supabase: SessionClient; userId: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data === null ? null : { supabase, userId: data.claims.sub };
}

/** For pages: like getSession(), but sends visitors without a session to the login page. */
export async function requireSession(): Promise<{ supabase: SessionClient; userId: string }> {
  // Always render at request time: pages depend on the session and on the current date.
  await connection();
  const session = await getSession();
  if (session === null) redirect("/login");
  return session;
}
