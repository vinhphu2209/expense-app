"use client";

import { type ReactElement, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAction } from "@/hooks/use-action";
import { type ActionResult, negateVnd, type SetBalanceInput, type Vnd } from "@/lib/domain";

import { AmountInput } from "./amount-input";

export type SetBalanceFormProps = {
  id: string;
  balance: Vnd;
  /** A debt is typed as a positive number and stored as a negative balance. */
  isDebt?: boolean;
  label: string;
  hint: string;
  onSave: (input: SetBalanceInput) => Promise<ActionResult>;
  onSaved?: () => void;
};

export function SetBalanceForm({
  id,
  balance,
  isDebt = false,
  label,
  hint,
  onSave,
  onSaved,
}: SetBalanceFormProps): ReactElement {
  const { isPending, run } = useAction();
  const shown = isDebt ? negateVnd(balance) : balance;
  const [value, setValue] = useState<Vnd | null>(shown > 0 ? shown : null);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (value === null) return;
        const next = isDebt ? negateVnd(value) : value;
        run(() => onSave({ id, balance: next }), "Đã cập nhật số dư", onSaved);
      }}
    >
      <Label htmlFor={`balance-${id}`}>{label}</Label>
      <AmountInput id={`balance-${id}`} value={value} onChange={setValue} placeholder="0" />
      <p className="text-sm text-muted-foreground">{hint}</p>
      <Button type="submit" className="h-12 text-base" disabled={isPending || value === null}>
        {isPending ? "Đang lưu…" : "Lưu số dư"}
      </Button>
    </form>
  );
}
