import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/db.types";

/** Values of the running local stack (`pnpm db:start`). */
export type LocalSupabase = { url: string; publishableKey: string; secretKey: string };
export type TestUser = { id: string; email: string; password: string };

const LOCAL_HOSTS = ["127.0.0.1", "localhost"];

/** Reads the keys from the CLI, so that tests can never use a hosted project by mistake. */
export function readLocalSupabase(): LocalSupabase {
  const output = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const read = (name: string): string => {
    const value = new RegExp(`^${name}="?([^"\\n]+)"?$`, "m").exec(output)?.[1];
    if (!value) throw new Error(`${name} is missing: is the local Supabase stack running?`);
    return value;
  };
  const url = read("API_URL");
  if (!LOCAL_HOSTS.includes(new URL(url).hostname)) throw new Error("Tests need a local Supabase");
  return { url, publishableKey: read("PUBLISHABLE_KEY"), secretKey: read("SECRET_KEY") };
}

/** A new user per run: tests start without data and never touch what is in the local database. */
export async function createTestUser(local: LocalSupabase): Promise<TestUser> {
  const email = `${randomUUID()}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const { data, error } = await newClient(local.url, local.secretKey).auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email, password };
}

/** Deletes the user with everything that belongs to it. */
export async function deleteTestUser(local: LocalSupabase, id: string): Promise<void> {
  const { error } = await newClient(local.url, local.secretKey).auth.admin.deleteUser(id);
  if (error) throw error;
}

/** Client signed in as the test user: row level security applies, as in the app. */
export async function signInTestUser(
  local: LocalSupabase,
  user: TestUser,
): Promise<SupabaseClient<Database>> {
  const client = newClient(local.url, local.publishableKey);
  const signedIn = await client.auth.signInWithPassword(user);
  if (signedIn.error) throw signedIn.error;
  const { error } = await client.rpc("fn_initialize_user");
  if (error) throw error;
  return client;
}

export function newClient(url: string, key: string): SupabaseClient<Database> {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
