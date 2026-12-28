import type { Metadata } from "next";
import type { ReactElement } from "react";

import { SummaryScreen } from "@/components/summary/summary-screen";
import { localDayOf, monthKeyOf, summarizeMonth, ZERO_VND } from "@/lib/domain";
import { ensureMonth, getMonthOverview } from "@/server/queries/months";
import { getEnvelopes } from "@/server/queries/reference";
import { countPendingIn, getLargestExpenses } from "@/server/queries/summary";
import { monthParam } from "@/server/search-params";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Tổng kết tháng" };

export default async function SummaryPage({
  searchParams,
}: PageProps<"/summary">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const month = await monthParam(searchParams);
  const now = new Date();
  const current = monthKeyOf(now);
  if (month === current) await ensureMonth(supabase, month);
  const [overview, envelopes, largest, pendingCount] = await Promise.all([
    getMonthOverview(supabase, month),
    getEnvelopes(supabase),
    getLargestExpenses(supabase, month),
    countPendingIn(supabase, month),
  ]);
  // A month planned ahead has a budget but no spending: nothing to look back on.
  const summary = overview === null || month > current ? null : summarizeMonth(overview, envelopes);
  return (
    <SummaryScreen
      month={month}
      summary={summary}
      largest={largest}
      envelopes={envelopes}
      status={overview?.isClosed ? "closed" : month === current ? "running" : "open"}
      today={localDayOf(now)}
      carriedIn={overview?.carriedIn ?? ZERO_VND}
      pendingCount={pendingCount}
    />
  );
}
