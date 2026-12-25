import type { ApiToken } from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** API tokens that still work, newest first. */
export async function getTokens(supabase: SessionClient): Promise<ApiToken[]> {
  const rows = unwrap(
    await supabase
      .from("api_tokens")
      .select("id, label, created_at, last_used_at")
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .order("id"),
  );
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
}
