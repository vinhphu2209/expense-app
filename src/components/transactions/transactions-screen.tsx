"use client";

import { Receipt, SlidersHorizontal } from "lucide-react";
import { type ReactElement, useState } from "react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import {
  type Account,
  type ActionResult,
  type Envelope,
  formatVnd,
  type MonthKey,
  type TransactionView,
  type UpdateTransactionInput,
} from "@/lib/domain";

import { MonthHeader } from "./month-header";
import { TransactionEditForm } from "./transaction-edit-form";
import { TransactionFiltersBar } from "./transaction-filters-bar";
import { TransactionRow } from "./transaction-row";
import {
  DEFAULT_TRANSACTION_FILTERS,
  filterTransactions,
  formatVietnameseDay,
  groupTransactionsByDay,
  isPendingExpense,
  sumExpenseTransactions,
  type TransactionFilters,
} from "./transactions-logic";

export type TransactionsScreenProps = {
  month: MonthKey;
  transactions: TransactionView[];
  accounts: Account[];
  envelopes: Envelope[];
  onUpdate: (input: UpdateTransactionInput) => Promise<ActionResult>;
  onDelete: (id: string) => Promise<ActionResult>;
};

export function TransactionsScreen({
  month,
  transactions,
  accounts,
  envelopes,
  onUpdate,
  onDelete,
}: TransactionsScreenProps): ReactElement {
  const [filters, setFilters] = useState<TransactionFilters>(DEFAULT_TRANSACTION_FILTERS);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(null);
  const [isDrawerBusy, setIsDrawerBusy] = useState<boolean>(false);

  const accountById = new Map<string, Account>();
  for (const account of accounts) {
    accountById.set(account.id, account);
  }
  const envelopeById = new Map<string, Envelope>();
  for (const envelope of envelopes) {
    envelopeById.set(envelope.id, envelope);
  }

  const filteredTransactions = filterTransactions(transactions, filters);
  const dayGroups = groupTransactionsByDay(filteredTransactions);
  const totalExpense = sumExpenseTransactions(filteredTransactions);

  const pendingExpenses = transactions.filter(isPendingExpense);
  const nextPending = pendingExpenses[0];

  const selectedTransaction =
    selectedTransactionId !== null
      ? (transactions.find((transaction) => transaction.id === selectedTransactionId) ?? null)
      : null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-4">
      <MonthHeader
        month={month}
        totalExpense={totalExpense}
        transactionCount={filteredTransactions.length}
        hasAnyTransactions={transactions.length > 0}
      />

      {nextPending ? (
        <button
          type="button"
          onClick={() => setSelectedTransactionId(nextPending.id)}
          className="min-h-11 rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-900"
        >
          Có {pendingExpenses.length} khoản chưa chọn danh mục nên chưa tính vào ngân sách. Chạm để
          chọn.
        </button>
      ) : null}

      <TransactionFiltersBar
        filters={filters}
        accounts={accounts}
        envelopes={envelopes}
        onChange={setFilters}
      />

      {transactions.length === 0 ? (
        <section
          aria-label="Danh sách trống"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Receipt className="size-6" aria-hidden />
          </span>
          <h2 className="mt-1 text-base font-medium text-foreground">Chưa có giao dịch nào</h2>
          <p className="max-w-xs text-sm text-muted-foreground">
            Tháng này chưa có khoản thu, chi hay chuyển khoản nào được ghi lại.
          </p>
        </section>
      ) : filteredTransactions.length === 0 ? (
        <section
          aria-label="Không có kết quả lọc"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <SlidersHorizontal className="size-6" aria-hidden />
          </span>
          <h2 className="mt-1 text-base font-medium text-foreground">Không có giao dịch phù hợp</h2>
          <p className="max-w-xs text-sm text-muted-foreground">
            Thử thay đổi hoặc xóa bộ lọc để xem các giao dịch khác trong tháng.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setFilters(DEFAULT_TRANSACTION_FILTERS)}
            className="mt-2 h-11 rounded-xl px-4"
          >
            Xóa bộ lọc
          </Button>
        </section>
      ) : (
        <div className="flex flex-col gap-5">
          {dayGroups.map((group) => (
            <section key={group.day} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-medium text-muted-foreground">
                  {formatVietnameseDay(group.day)}
                </h2>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  Chi: {formatVnd(group.expenseTotal)}
                </span>
              </div>
              <div className="divide-y divide-border/60 rounded-2xl border border-border bg-card">
                {group.transactions.map((transaction) => {
                  const account = accountById.get(transaction.accountId);
                  const toAccount = transaction.toAccountId
                    ? accountById.get(transaction.toAccountId)
                    : null;
                  const envelope = transaction.envelopeId
                    ? (envelopeById.get(transaction.envelopeId) ?? null)
                    : null;

                  return (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      accountName={account?.name ?? "Tài khoản khác"}
                      toAccountName={toAccount?.name ?? null}
                      envelope={envelope}
                      onSelect={(item) => setSelectedTransactionId(item.id)}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <Drawer
        open={selectedTransaction !== null}
        onOpenChange={(open) => {
          if (!open && !isDrawerBusy) {
            setSelectedTransactionId(null);
          }
        }}
        showSwipeHandle
      >
        <DrawerContent className="pb-safe">
          {selectedTransaction !== null && (
            <TransactionEditForm
              key={selectedTransaction.id}
              transaction={selectedTransaction}
              accounts={accounts}
              envelopes={envelopes}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onClose={() => setSelectedTransactionId(null)}
              onBusyChange={setIsDrawerBusy}
            />
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
