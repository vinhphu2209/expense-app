import { MAX_TEMPLATES, type QuickTemplate, QuickTemplateSchema } from "@/lib/domain";

import { unwrap } from "../errors";
import type { SessionClient } from "../session";

import "server-only";

/** Quick-add templates, the oldest first so that buttons keep their place. */
export async function getTemplates(supabase: SessionClient): Promise<QuickTemplate[]> {
  const rows = unwrap(
    await supabase
      .from("quick_templates")
      .select("id, label, amount, envelope_id, account_id")
      .order("created_at")
      .order("id")
      .limit(MAX_TEMPLATES),
  );
  return rows.map((row) =>
    QuickTemplateSchema.parse({
      id: row.id,
      label: row.label,
      amount: row.amount,
      envelopeId: row.envelope_id,
      accountId: row.account_id,
    }),
  );
}
