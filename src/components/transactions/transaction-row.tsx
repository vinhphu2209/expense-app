"use client";

import { ArrowDownLeft, ArrowLeftRight, Lock } from "lucide-react";
import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { Badge } from "@/components/ui/badge";
import { type Envelope, formatVnd, type TransactionView } from "@/lib/domain";
import { cn } from "@/lib/utils";

import { isPendingExpense } from "./transactions-logic";

export type TransactionRowProps = {
  transaction: TransactionView;
  accountName: string;
  toAccountName: string | null;
  envelope: Envelope | null;
  onSelect: (transaction: TransactionView) => void;
};

export function TransactionRow({
  transaction,
  accountName,
  toAccountName,
  envelope,
  onSelect,
}: TransactionRowProps): ReactElement {
  const formattedAmount = formatVnd(transaction.amount);

  const isPending = isPendingExpense(transaction);

  const title =
    transaction.type === "expense"
      ? (envelope?.name ?? (isPending ? "Chưa chọn danh mục" : "Chi tiêu"))
      : transaction.type === "income"
        ? "Thu nhập"
        : `${accountName} → ${toAccountName ?? "Tài khoản khác"}`;

  const subtitle =
    transaction.type === "transfer"
      ? (transaction.note ?? "Chuyển khoản nội bộ")
      : transaction.note
        ? `${accountName} · ${transaction.note}`
        : accountName;

  return (
    <button
      type="button"
      onClick={() => onSelect(transaction)}
      className="flex min-h-14 w-full touch-manipulation items-center gap-3 px-3.5 py-2.5 text-left transition-colors outline-none first:rounded-t-2xl last:rounded-b-2xl hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted/70"
    >
      {transaction.type === "expense" && (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
          <EnvelopeIcon name={envelope?.icon ?? null} className="size-4" />
        </span>
      )}
      {transaction.type === "income" && (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
          <ArrowDownLeft className="size-4" aria-hidden />
        </span>
      )}
      {transaction.type === "transfer" && (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
          <ArrowLeftRight className="size-4" aria-hidden />
        </span>
      )}

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "truncate text-sm font-medium",
              isPending ? "text-amber-700" : "text-foreground",
            )}
          >
            {title}
          </span>
          {transaction.type === "income" && <Badge variant="secondary">Thu</Badge>}
          {transaction.type === "transfer" && <Badge variant="outline">Chuyển</Badge>}
          {transaction.type === "expense" && envelope?.isArchived && (
            <Badge variant="secondary">Đã lưu trữ</Badge>
          )}
          {transaction.type === "expense" && transaction.isSplit && (
            <Badge variant="outline">Tách</Badge>
          )}
          {transaction.isLocked && (
            <>
              <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="sr-only">Tháng đã đóng</span>
            </>
          )}
        </span>
        <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
      </span>

      <span className="flex shrink-0 items-center gap-1 text-right text-sm tabular-nums">
        {transaction.type === "expense" && (
          <span className="font-semibold text-foreground">-{formattedAmount}</span>
        )}
        {transaction.type === "income" && (
          <span className="font-semibold text-emerald-700">+{formattedAmount}</span>
        )}
        {transaction.type === "transfer" && (
          <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
            <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden />
            <span>{formattedAmount}</span>
          </span>
        )}
      </span>
    </button>
  );
}
