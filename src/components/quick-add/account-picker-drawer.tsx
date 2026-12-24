"use client";

import { Check, Wallet } from "lucide-react";
import type { ReactElement } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { type Account, formatVnd } from "@/lib/domain";
import { cn } from "@/lib/utils";

export type AccountPickerDrawerProps = {
  open: boolean;
  title: string;
  accounts: readonly Account[];
  selectedId: string | null;
  excludeAccountId?: string | null;
  onOpenChange: (open: boolean) => void;
  onSelect: (accountId: string) => void;
};

export function AccountPickerDrawer({
  open,
  title,
  accounts,
  selectedId,
  excludeAccountId = null,
  onOpenChange,
  onSelect,
}: AccountPickerDrawerProps): ReactElement {
  const visibleAccounts = excludeAccountId
    ? accounts.filter((account) => account.id !== excludeAccountId)
    : accounts;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent className="pb-safe">
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>Chọn tài khoản thực hiện giao dịch</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-1.5 overflow-y-auto px-4 pt-4 pb-6">
          {visibleAccounts.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Không có tài khoản khả dụng.
            </p>
          ) : (
            visibleAccounts.map((account) => {
              const isSelected = account.id === selectedId;
              return (
                <button
                  key={account.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    onSelect(account.id);
                    onOpenChange(false);
                  }}
                  className={cn(
                    "flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    isSelected
                      ? "bg-primary/8 font-medium text-foreground"
                      : "text-foreground hover:bg-muted/70",
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Wallet className="size-4" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-1.5 text-sm">
                      <span className="truncate">{account.name}</span>
                      {account.type === "liability" && <Badge variant="outline">Công nợ</Badge>}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Số dư: {formatVnd(account.balance)}
                    </span>
                  </span>
                  {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                </button>
              );
            })
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
