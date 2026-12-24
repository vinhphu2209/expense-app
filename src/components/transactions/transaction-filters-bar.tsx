"use client";

import { Check, ChevronDown, Wallet, X } from "lucide-react";
import { type ReactElement, useState } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { Badge } from "@/components/ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { Account, Envelope } from "@/lib/domain";
import { cn } from "@/lib/utils";

import {
  DEFAULT_TRANSACTION_FILTERS,
  groupEnvelopesForPicker,
  hasActiveFilters,
  type TransactionFilters,
  type TransactionTypeFilter,
} from "./transactions-logic";

export type TransactionFiltersBarProps = {
  filters: TransactionFilters;
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  onChange: (next: TransactionFilters) => void;
};

const TYPE_OPTIONS: readonly { value: TransactionTypeFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "expense", label: "Chi tiêu" },
  { value: "income", label: "Thu nhập" },
  { value: "transfer", label: "Chuyển khoản" },
];

export function TransactionFiltersBar({
  filters,
  accounts,
  envelopes,
  onChange,
}: TransactionFiltersBarProps): ReactElement {
  const [accountDrawerOpen, setAccountDrawerOpen] = useState<boolean>(false);
  const [envelopeDrawerOpen, setEnvelopeDrawerOpen] = useState<boolean>(false);

  const selectedAccount = accounts.find((account) => account.id === filters.accountId) ?? null;
  const selectedEnvelope = envelopes.find((envelope) => envelope.id === filters.envelopeId) ?? null;
  const envelopeGroups = groupEnvelopesForPicker(envelopes, null, true);
  const active = hasActiveFilters(filters);

  return (
    <div className="flex flex-col gap-2">
      <div
        role="radiogroup"
        aria-label="Lọc theo loại giao dịch"
        className="flex gap-1.5 overflow-x-auto pb-0.5"
      >
        {TYPE_OPTIONS.map((option) => {
          const isSelected = filters.type === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange({ ...filters, type: option.value })}
              className={cn(
                "min-h-11 shrink-0 touch-manipulation rounded-xl border px-3 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50",
                isSelected
                  ? "border-primary bg-primary font-medium text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setEnvelopeDrawerOpen(true)}
          className={cn(
            "inline-flex min-h-11 max-w-full touch-manipulation items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            selectedEnvelope
              ? "border-primary/40 bg-primary/8 font-medium text-foreground"
              : "border-border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          {selectedEnvelope && (
            <EnvelopeIcon name={selectedEnvelope.icon} className="size-4 shrink-0" />
          )}
          <span className="truncate">
            {selectedEnvelope ? `Danh mục: ${selectedEnvelope.name}` : "Danh mục: Tất cả"}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => setAccountDrawerOpen(true)}
          className={cn(
            "inline-flex min-h-11 max-w-full touch-manipulation items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            selectedAccount
              ? "border-primary/40 bg-primary/8 font-medium text-foreground"
              : "border-border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <Wallet className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">
            {selectedAccount ? `Tài khoản: ${selectedAccount.name}` : "Tài khoản: Tất cả"}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>

        {active && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_TRANSACTION_FILTERS)}
            className="inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-4 shrink-0" aria-hidden />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      <Drawer open={accountDrawerOpen} onOpenChange={setAccountDrawerOpen} showSwipeHandle>
        <DrawerContent className="pb-safe">
          <DrawerHeader>
            <DrawerTitle>Lọc theo tài khoản</DrawerTitle>
            <DrawerDescription>
              Hiển thị giao dịch liên quan tới tài khoản đã chọn
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-1 overflow-y-auto px-4 pt-4 pb-6">
            <button
              type="button"
              aria-pressed={filters.accountId === ""}
              onClick={() => {
                onChange({ ...filters, accountId: "" });
                setAccountDrawerOpen(false);
              }}
              className={cn(
                "flex min-h-11 w-full touch-manipulation items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                filters.accountId === ""
                  ? "bg-primary/8 font-medium text-foreground"
                  : "text-foreground hover:bg-muted/70",
              )}
            >
              <span>Tất cả tài khoản</span>
              {filters.accountId === "" && (
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
              )}
            </button>
            {accounts.map((account) => {
              const isSelected = filters.accountId === account.id;
              return (
                <button
                  key={account.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    onChange({ ...filters, accountId: account.id });
                    setAccountDrawerOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 w-full touch-manipulation items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    isSelected
                      ? "bg-primary/8 font-medium text-foreground"
                      : "text-foreground hover:bg-muted/70",
                  )}
                >
                  <Wallet className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{account.name}</span>
                  {account.type === "liability" && <Badge variant="outline">Công nợ</Badge>}
                  {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={envelopeDrawerOpen} onOpenChange={setEnvelopeDrawerOpen} showSwipeHandle>
        <DrawerContent className="pb-safe">
          <DrawerHeader>
            <DrawerTitle>Lọc theo danh mục</DrawerTitle>
            <DrawerDescription>Bao gồm cả các danh mục đã lưu trữ</DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-4 pb-6">
            <button
              type="button"
              aria-pressed={filters.envelopeId === ""}
              onClick={() => {
                onChange({ ...filters, envelopeId: "" });
                setEnvelopeDrawerOpen(false);
              }}
              className={cn(
                "flex min-h-11 w-full touch-manipulation items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                filters.envelopeId === ""
                  ? "bg-primary/8 font-medium text-foreground"
                  : "text-foreground hover:bg-muted/70",
              )}
            >
              <span>Tất cả danh mục</span>
              {filters.envelopeId === "" && (
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
              )}
            </button>
            {envelopeGroups.map((group) => (
              <section key={group.groupName} className="flex flex-col gap-1">
                <h3 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {group.groupName}
                </h3>
                {group.envelopes.map((envelope) => {
                  const isSelected = filters.envelopeId === envelope.id;
                  return (
                    <button
                      key={envelope.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onChange({ ...filters, envelopeId: envelope.id });
                        setEnvelopeDrawerOpen(false);
                      }}
                      className={cn(
                        "flex min-h-11 w-full touch-manipulation items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        isSelected
                          ? "bg-primary/8 font-medium text-foreground"
                          : "text-foreground hover:bg-muted/70",
                      )}
                    >
                      <EnvelopeIcon name={envelope.icon} className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{envelope.name}</span>
                      {envelope.isArchived && <Badge variant="secondary">Đã lưu trữ</Badge>}
                      {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
