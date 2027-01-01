import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { MonthCloseScreen } from "@/components/month-close/month-close-screen";
import { ReopenButton } from "@/components/month-close/reopen-button";
import { UnsentWarning } from "@/components/offline/unsent-warning";
import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, listShortItems, monthKeyOf, monthRange, nextBudgets } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { closeMonth, reopenMonth } from "@/server/actions/budget";
import { getRepayments } from "@/server/queries/cover";
import {
  countPending,
  ensureMonth,
  getCloseDefaults,
  getMonthOverview,
  getMonthToClose,
  toCloseInput,
} from "@/server/queries/months";
import { getEnvelopes } from "@/server/queries/reference";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Đóng tháng" };

export default async function MonthClosePage(): Promise<ReactElement> {
  const { supabase, userId } = await requireSession();
  const current = monthKeyOf(new Date());
  await ensureMonth(supabase, current);
  const month = (await getMonthToClose(supabase)) ?? current;
  const [overview, next, previous, repayments, envelopes, defaults, pending] = await Promise.all([
    getMonthOverview(supabase, month),
    getMonthOverview(supabase, addMonths(month, 1)),
    getMonthOverview(supabase, addMonths(month, -1)),
    getRepayments(supabase, month),
    getEnvelopes(supabase),
    getCloseDefaults(supabase),
    countPending(supabase, monthRange(month).to),
  ]);

  // A future month cannot be closed: it has no real spending yet.
  const canClose = overview !== null && !overview.isClosed && month <= current && pending === 0;
  return (
    <>
      <div className="px-4 pt-4 empty:hidden">
        <UnsentWarning
          userId={userId}
          advice="Các khoản này chưa được tính, gửi xong rồi hãy đóng tháng."
        />
      </div>
      {canClose ? (
        <MonthCloseScreen
          key={month}
          month={month}
          isCurrentMonth={month === current}
          shortCount={listShortItems(overview.lines, envelopes).length}
          numbers={toCloseInput(overview, envelopes, repayments)}
          envelopes={envelopes}
          planned={new Map(overview.lines.map((line) => [line.envelopeId, line.planned]))}
          budgets={nextBudgets(overview, next, repayments, envelopes)}
          defaults={defaults}
          onClose={closeMonth}
        />
      ) : (
        <div className="flex flex-col gap-4 px-4 py-4">
          <BackHeader title="Đóng tháng" href="/more" />
          <p className="text-sm text-muted-foreground">
            {pending > 0
              ? `Còn ${pending} khoản chi chưa chọn danh mục tính đến hết ${monthLabel(month).toLowerCase()}. Chọn xong rồi hãy đóng tháng.`
              : "Các tháng đến nay đều đã đóng."}
          </p>
        </div>
      )}
      {previous?.canReopen ? (
        <div className="flex flex-col gap-2 px-4 pb-6">
          <p className="text-sm text-muted-foreground">
            {monthLabel(previous.month)} đã đóng. Mở lại nếu bạn quên nhập khoản chi.
          </p>
          <Link
            href={`/summary?month=${previous.month}`}
            className={cn(buttonVariants(), "h-12 text-base")}
          >
            Xem tổng kết {monthLabel(previous.month).toLowerCase()}
          </Link>
          <ReopenButton month={previous.month} onReopen={reopenMonth} />
        </div>
      ) : null}
    </>
  );
}
