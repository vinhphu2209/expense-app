import type { Metadata } from "next";
import type { ReactElement } from "react";

import { BudgetScreen } from "@/components/budget/budget-screen";
import { PlanMonthButton } from "@/components/budget/plan-month-button";
import { MonthNav } from "@/components/shared/month-nav";
import { addMonths, listShortItems, monthKeyOf } from "@/lib/domain";
import { planMonth, saveBudget } from "@/server/actions/budget";
import { getTransfers } from "@/server/queries/cover";
import { ensureMonth, getMonthOverview, getMonthToClose } from "@/server/queries/months";
import { getEnvelopes } from "@/server/queries/reference";
import { countPendingIn } from "@/server/queries/summary";
import { monthParam } from "@/server/search-params";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Ngân sách" };

export default async function BudgetPage({
  searchParams,
}: PageProps<"/budget">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const month = await monthParam(searchParams);
  // The current month always has a budget; other months only once something was planned.
  const current = monthKeyOf(new Date());
  if (month === current) await ensureMonth(supabase, month);
  const [overview, envelopes, monthToClose, transfers, pendingCount] = await Promise.all([
    getMonthOverview(supabase, month),
    getEnvelopes(supabase),
    getMonthToClose(supabase),
    getTransfers(supabase, month),
    countPendingIn(supabase, month),
  ]);
  if (overview === null) {
    return (
      <div className="flex flex-col gap-5 px-4 py-4">
        <MonthNav month={month} path="/budget" />
        <p className="py-10 text-center text-sm text-muted-foreground">
          Tháng này chưa có ngân sách.
        </p>
        {month === addMonths(current, 1) ? (
          <PlanMonthButton month={month} onPlan={planMonth} />
        ) : null}
      </div>
    );
  }
  return (
    <BudgetScreen
      key={month}
      overview={overview}
      shortCount={month === monthToClose ? listShortItems(overview.lines, envelopes).length : 0}
      envelopes={envelopes}
      transfers={transfers}
      pendingCount={pendingCount}
      isPast={month < current}
      onSave={saveBudget}
    />
  );
}
