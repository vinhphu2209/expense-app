import type { Metadata } from "next";
import type { ReactElement } from "react";

import { AlertSetting } from "@/components/settings/alert-setting";
import { BackHeader } from "@/components/shared/back-header";
import { saveAlertPct } from "@/server/actions/settings";
import { getAlertPct } from "@/server/queries/alerts";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Cài đặt" };

export default async function SettingsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const alertPct = await getAlertPct(supabase);
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <BackHeader title="Cài đặt" href="/more" />
      <AlertSetting pct={alertPct} onSave={saveAlertPct} />
    </div>
  );
}
