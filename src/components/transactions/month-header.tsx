"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { addMonths, formatVnd, type MonthKey, type Vnd } from "@/lib/domain";

import { formatMonthLabel } from "./transactions-logic";

export type MonthHeaderProps = {
  month: MonthKey;
  totalExpense: Vnd;
  transactionCount: number;
  hasAnyTransactions: boolean;
};

const NAV_LINK_CLASS =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors outline-none touch-manipulation hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50";

export function MonthHeader({
  month,
  totalExpense,
  transactionCount,
  hasAnyTransactions,
}: MonthHeaderProps): ReactElement {
  const prevMonth = addMonths(month, -1);
  const nextMonth = addMonths(month, 1);
  const subtitle =
    transactionCount > 0
      ? `Chi tiêu: ${formatVnd(totalExpense)} · ${transactionCount} giao dịch`
      : hasAnyTransactions
        ? "0 giao dịch phù hợp"
        : "Chưa có giao dịch";

  return (
    <header className="flex items-center justify-between gap-2">
      <Link
        href={`/transactions?month=${prevMonth}`}
        aria-label="Tháng trước"
        className={NAV_LINK_CLASS}
      >
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col items-center text-center">
        <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
          {formatMonthLabel(month)}
        </h1>
        <p className="text-xs text-muted-foreground tabular-nums">{subtitle}</p>
      </div>
      <Link
        href={`/transactions?month=${nextMonth}`}
        aria-label="Tháng sau"
        className={NAV_LINK_CLASS}
      >
        <ChevronRight className="size-5" aria-hidden />
      </Link>
    </header>
  );
}
