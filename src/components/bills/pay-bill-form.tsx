"use client";

import { type ReactElement, useId, useState } from "react";

import { buildOccurredAt } from "@/components/quick-add/quick-add-logic";
import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelectOption } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import {
  type Account,
  type ActionResult,
  type DueBill,
  localDayOf,
  type PayBillInput,
  type Vnd,
} from "@/lib/domain";

import { payingAccountId, payingAccounts } from "./bills-logic";
import { SelectField } from "./select-field";

export type PayBillFormProps = {
  item: DueBill;
  accounts: readonly Account[];
  onPay: (input: PayBillInput) => Promise<ActionResult>;
  onDone: () => void;
};

export function PayBillForm({ item, accounts, onPay, onDone }: PayBillFormProps): ReactElement {
  const formId = useId();
  const { isPending, run } = useAction();
  const [amount, setAmount] = useState<Vnd | null>(item.bill.expectedAmount);
  const [accountId, setAccountId] = useState(payingAccountId(accounts, item.bill) ?? "");
  // The day now, not of the page, which may have been loaded before midnight.
  const [today] = useState(() => localDayOf(new Date()));
  const [day, setDay] = useState(today);
  const canPay = amount !== null && amount > 0 && accountId !== "" && day !== "" && day <= today;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canPay) return;
        const input: PayBillInput = {
          billId: item.bill.id,
          month: item.month,
          amount,
          accountId,
          occurredAt: buildOccurredAt(day, new Date()),
        };
        run(() => onPay(input), "Đã ghi là đã trả", onDone);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-amount`}>Số tiền</Label>
        <AmountInput
          id={`${formId}-amount`}
          value={amount}
          onChange={setAmount}
          placeholder="0"
          className="h-12 text-lg"
        />
      </div>
      <SelectField label="Trả từ" value={accountId} onChange={setAccountId}>
        {payingAccounts(accounts, item.bill.toAccountId).map((account) => (
          <NativeSelectOption key={account.id} value={account.id}>
            {account.name}
          </NativeSelectOption>
        ))}
      </SelectField>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-day`}>Ngày trả</Label>
        <Input
          id={`${formId}-day`}
          type="date"
          className="h-11 text-base"
          max={today}
          value={day}
          onChange={(event) => {
            setDay(event.target.value);
          }}
        />
      </div>
      <Button type="submit" className="h-12 text-base" disabled={isPending || !canPay}>
        {isPending ? "Đang lưu…" : "Đã trả"}
      </Button>
    </form>
  );
}
