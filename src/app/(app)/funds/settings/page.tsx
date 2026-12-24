import type { Metadata } from "next";
import type { ReactElement } from "react";

import { FundSettingsForm } from "@/components/funds/fund-settings-form";
import { saveFundSettings } from "@/server/actions/balances";
import { getEnvelopes } from "@/server/queries/reference";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Mục tiêu và tỷ lệ" };

export default async function FundSettingsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const envelopes = await getEnvelopes(supabase);
  return (
    <FundSettingsForm
      funds={envelopes.filter((envelope) => envelope.isFund && !envelope.isArchived)}
      onSave={saveFundSettings}
    />
  );
}
