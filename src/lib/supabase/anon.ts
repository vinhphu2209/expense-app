import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "@/env";
import type { Database } from "@/lib/db.types";

import "server-only";

/** Client without a session. It can only call the ingest functions, which need an API token. */
export function createAnonClient(): SupabaseClient<Database> {
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
