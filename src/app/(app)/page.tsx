import type { Metadata } from "next";
import type { ReactElement } from "react";
import { z } from "zod";

import { QuickAddScreen } from "@/components/quick-add/quick-add-screen";
import { parseVnd } from "@/lib/domain";
import { createSplit, createTransaction } from "@/server/actions/transactions";
import { getAccounts, getEnvelopes } from "@/server/queries/reference";
import { getSuggestedEnvelopeIds } from "@/server/queries/transactions";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Nhập giao dịch" };

const TextParam = z.string().max(200).optional().catch(undefined);

/** Accepts `?amount=45k&envelope=<id>&note=…` for iPhone Shortcuts (plan §5, S1). */
export default async function HomePage({ searchParams }: PageProps<"/">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const [params, accounts, envelopes, suggestedEnvelopeIds] = await Promise.all([
    searchParams,
    getAccounts(supabase),
    getEnvelopes(supabase),
    getSuggestedEnvelopeIds(supabase, new Date()),
  ]);
  return (
    <QuickAddScreen
      accounts={accounts}
      envelopes={envelopes.filter((envelope) => !envelope.isArchived)}
      suggestedEnvelopeIds={suggestedEnvelopeIds}
      prefill={{
        amount: parseVnd(TextParam.parse(params.amount) ?? "") ?? undefined,
        envelopeId: TextParam.parse(params.envelope),
        note: TextParam.parse(params.note),
      }}
      onSave={createTransaction}
      onSaveSplit={createSplit}
    />
  );
}
