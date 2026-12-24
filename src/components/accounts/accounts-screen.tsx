"use client";

import { type ReactElement, useState } from "react";

import { BackHeader } from "@/components/shared/back-header";
import { SetBalanceForm } from "@/components/shared/set-balance-form";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  type Account,
  type ActionResult,
  formatVnd,
  negateVnd,
  type SetBalanceInput,
  sumVnd,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type AccountsScreenProps = {
  accounts: Account[];
  onSetBalance: (input: SetBalanceInput) => Promise<ActionResult>;
};

export function AccountsScreen({ accounts, onSetBalance }: AccountsScreenProps): ReactElement {
  const [selected, setSelected] = useState<Account | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <BackHeader title="Tài khoản" href="/more" />
      <div className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Tiền đang có, đã trừ nợ</p>
        <p className="text-2xl font-semibold tabular-nums">
          {formatVnd(sumVnd(accounts.map((account) => account.balance)))}
        </p>
      </div>
      <ul className="divide-y rounded-xl border">
        {accounts.map((account) => {
          const isDebt = account.type === "liability";
          return (
            <li key={account.id}>
              <button
                type="button"
                className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-left active:bg-muted"
                onClick={() => {
                  setSelected(account);
                  setIsOpen(true);
                }}
              >
                <span>
                  <span className="block font-medium">{account.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {isDebt ? "Đang nợ" : account.isDefault ? "Mặc định" : "Số dư"}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    !isDebt && account.balance < 0 && "text-destructive",
                  )}
                >
                  {formatVnd(isDebt ? negateVnd(account.balance) : account.balance)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{selected?.name}</DrawerTitle>
            <DrawerDescription>Đặt lại cho khớp với số tiền thực tế.</DrawerDescription>
          </DrawerHeader>
          {selected ? (
            <div className="p-4 pb-8">
              <SetBalanceForm
                key={selected.id}
                id={selected.id}
                balance={selected.balance}
                isDebt={selected.type === "liability"}
                label={selected.type === "liability" ? "Số tiền đang nợ" : "Số dư hiện tại"}
                hint="Nếu lệch vì quên nhập một khoản, bạn nên nhập khoản đó thay vì sửa số dư."
                onSave={onSetBalance}
                onSaved={() => {
                  setIsOpen(false);
                }}
              />
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
