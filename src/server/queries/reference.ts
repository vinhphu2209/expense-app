import { type Account, AccountSchema, type Envelope, EnvelopeSchema } from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** Active accounts with their current balance, the default account first. */
export async function getAccounts(supabase: SessionClient): Promise<Account[]> {
  const [accounts, balances] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, name, type, is_default")
      .is("archived_at", null)
      .order("is_default", { ascending: false })
      .order("created_at")
      .order("name"),
    supabase.from("v_account_balance").select("account_id, balance"),
  ]);
  const byId = new Map(unwrap(balances).map((row) => [row.account_id, row.balance]));
  return unwrap(accounts).map((row) =>
    AccountSchema.parse({
      id: row.id,
      name: row.name,
      type: row.type,
      isDefault: row.is_default,
      balance: byId.get(row.id) ?? 0,
    }),
  );
}

/** All envelopes in display order, archived ones included. */
export async function getEnvelopes(supabase: SessionClient): Promise<Envelope[]> {
  const [groups, envelopes] = await Promise.all([
    supabase.from("envelope_groups").select("id, name, sort_order"),
    supabase
      .from("envelopes")
      .select("id, group_id, name, rollover, target_amount, pour_pct, icon, archived_at")
      .order("sort_order")
      .order("name"),
  ]);
  const groupById = new Map(unwrap(groups).map((group) => [group.id, group]));
  const orderOf = (groupId: string) => groupById.get(groupId)?.sort_order ?? 0;
  return unwrap(envelopes)
    .toSorted((a, b) => orderOf(a.group_id) - orderOf(b.group_id))
    .map((row) =>
      EnvelopeSchema.parse({
        id: row.id,
        groupId: row.group_id,
        groupName: groupById.get(row.group_id)?.name ?? "",
        name: row.name,
        isFund: row.rollover,
        targetAmount: row.target_amount,
        pourPct: row.pour_pct,
        icon: row.icon,
        isArchived: row.archived_at !== null,
      }),
    );
}
