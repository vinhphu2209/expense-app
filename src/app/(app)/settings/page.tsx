import type { Metadata } from "next";
import type { ReactElement } from "react";

import { AlertSetting } from "@/components/settings/alert-setting";
import { TemplateList } from "@/components/settings/template-list";
import { BackHeader } from "@/components/shared/back-header";
import { saveAlertPct } from "@/server/actions/settings";
import { deleteTemplate, saveTemplate } from "@/server/actions/templates";
import { getAlertPct } from "@/server/queries/alerts";
import { getAccounts, getEnvelopes } from "@/server/queries/reference";
import { getTemplates } from "@/server/queries/templates";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Cài đặt" };

export default async function SettingsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const [alertPct, templates, accounts, envelopes] = await Promise.all([
    getAlertPct(supabase),
    getTemplates(supabase),
    getAccounts(supabase),
    getEnvelopes(supabase),
  ]);
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <BackHeader title="Cài đặt" href="/more" />
      <TemplateList
        templates={templates}
        accounts={accounts}
        envelopes={envelopes.filter((envelope) => !envelope.isArchived)}
        onSave={saveTemplate}
        onDelete={deleteTemplate}
      />
      <AlertSetting pct={alertPct} onSave={saveAlertPct} />
    </div>
  );
}
