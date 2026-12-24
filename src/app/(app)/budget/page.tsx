import type { Metadata } from "next";
import type { ReactElement } from "react";

import { BudgetScreen } from "@/components/budget/budget-screen";
import { MonthNav } from "@/components/shared/month-nav";
import { monthKeyOf } from "@/lib/domain";
import { saveBudget } from "@/server/actions/budget";
import { ensureMonth, getMonthOverview } from "@/server/queries/months";
import { getEnvelopes } from "@/server/queries/reference";
import { monthParam } from "@/server/search-params";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Ngân sách" };

export default async function BudgetPage({
  searchParams,
}: PageProps<"/budget">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const month = await monthParam(searchParams);
  // The current month always has a budget; other months only once something was planned.
  if (month === monthKeyOf(new Date())) await ensureMonth(supabase, month);
  const [overview, envelopes] = await Promise.all([
    getMonthOverview(supabase, month),
    getEnvelopes(supabase),
  ]);
  if (overview === null) {
    return (
      <div className="flex flex-col gap-5 px-4 py-4">
        <MonthNav month={month} path="/budget" />
        <p className="py-10 text-center text-sm text-muted-foreground">
          Tháng này chưa có ngân sách.
        </p>
      </div>
    );
  }
  return <BudgetScreen key={month} overview={overview} envelopes={envelopes} onSave={saveBudget} />;
}
