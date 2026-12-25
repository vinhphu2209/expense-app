"use client";

import { type ReactElement, useId, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelectOption } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import {
  type Account,
  type ActionResult,
  type Bill,
  BillSchema,
  type Envelope,
  type MonthKey,
  type SaveBillInput,
  type Vnd,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import { monthFromInput, payingAccountId, payingAccounts } from "./bills-logic";
import { SelectField } from "./select-field";

export type BillFormProps = {
  /** Null for a new bill. */
  bill: Bill | null;
  currentMonth: MonthKey;
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  onSave: (input: SaveBillInput) => Promise<ActionResult>;
  onStop: (id: string) => Promise<ActionResult>;
  onDone: () => void;
};

const KINDS = [
  { value: "bill", label: "Hóa đơn" },
  { value: "debt", label: "Trả nợ" },
] as const;

export function BillForm({
  bill,
  currentMonth,
  accounts,
  envelopes,
  onSave,
  onStop,
  onDone,
}: BillFormProps): ReactElement {
  const formId = useId();
  const { isPending, run } = useAction();
  const debtAccounts = accounts.filter((account) => account.type === "liability");
  const usableEnvelopes = envelopes.filter(
    (envelope) => !envelope.isArchived || envelope.id === bill?.envelopeId,
  );
  // Stays the same while the form is open: saving again after a lost answer changes the same bill.
  const [id] = useState(() => bill?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState<"bill" | "debt">(bill?.toAccountId ? "debt" : "bill");
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState<Vnd | null>(bill?.expectedAmount ?? null);
  const [dueDay, setDueDay] = useState(bill ? String(bill.dueDay) : "");
  const [envelopeId, setEnvelopeId] = useState(bill?.envelopeId ?? "");
  const [toAccountId, setToAccountId] = useState(bill?.toAccountId ?? debtAccounts[0]?.id ?? "");
  const [accountId, setAccountId] = useState(payingAccountId(accounts, bill) ?? "");
  const [firstMonth, setFirstMonth] = useState((bill?.firstMonth ?? currentMonth).slice(0, 7));
  const [lastMonth, setLastMonth] = useState(bill?.lastMonth?.slice(0, 7) ?? "");
  const [isStopping, setIsStopping] = useState(false);

  const isDebt = kind === "debt";
  const fromAccounts = payingAccounts(accounts, isDebt ? toAccountId : null);
  const fromAccountId = fromAccounts.some((account) => account.id === accountId)
    ? accountId
    : (fromAccounts[0]?.id ?? "");
  const isLastMonthValid = lastMonth === "" || monthFromInput(lastMonth) !== null;
  const parsed = BillSchema.safeParse({
    id,
    name,
    accountId: fromAccountId,
    envelopeId: isDebt ? null : envelopeId,
    toAccountId: isDebt ? toAccountId : null,
    expectedAmount: amount,
    dueDay: Number(dueDay),
    firstMonth: monthFromInput(firstMonth),
    lastMonth: monthFromInput(lastMonth),
  });

  return (
    <form
      className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!parsed.success || !isLastMonthValid) return;
        run(() => onSave(parsed.data), "Đã lưu", onDone);
      }}
    >
      <div role="radiogroup" aria-label="Loại" className="grid grid-cols-2 rounded-xl bg-muted p-1">
        {KINDS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={kind === option.value}
            className={cn(
              "min-h-11 rounded-lg text-sm",
              kind === option.value
                ? "bg-background font-medium shadow-xs"
                : "text-muted-foreground",
            )}
            onClick={() => {
              setKind(option.value);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {isDebt
          ? "Trả nợ là chuyển tiền sang tài khoản nợ, không tính là chi tiêu lần nữa."
          : "Khi trả, app tự tạo một khoản chi trong danh mục bạn chọn."}
      </p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-name`}>Tên</Label>
        <Input
          id={`${formId}-name`}
          className="h-11 text-base"
          maxLength={60}
          placeholder={isDebt ? "Ví dụ: Shopee trả góp" : "Ví dụ: Internet"}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>

      {isDebt ? (
        debtAccounts.length === 0 ? (
          <p className="text-sm text-destructive">Bạn chưa có tài khoản nợ nào.</p>
        ) : (
          <SelectField label="Tài khoản nợ" value={toAccountId} onChange={setToAccountId}>
            {debtAccounts.map((account) => (
              <NativeSelectOption key={account.id} value={account.id}>
                {account.name}
              </NativeSelectOption>
            ))}
          </SelectField>
        )
      ) : (
        <SelectField label="Danh mục" value={envelopeId} onChange={setEnvelopeId}>
          <NativeSelectOption value="" disabled>
            Chọn danh mục
          </NativeSelectOption>
          {usableEnvelopes.map((envelope) => (
            <NativeSelectOption key={envelope.id} value={envelope.id}>
              {envelope.name}
            </NativeSelectOption>
          ))}
        </SelectField>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-amount`}>Số tiền thường trả</Label>
          <AmountInput
            id={`${formId}-amount`}
            value={amount}
            onChange={(value) => {
              setAmount(value === 0 ? null : value);
            }}
            placeholder="Có thể để trống"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-day`}>Ngày đến hạn</Label>
          <Input
            id={`${formId}-day`}
            className="h-11 text-right text-base"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1–31"
            value={dueDay}
            onChange={(event) => {
              setDueDay(event.target.value.replace(/\D/g, "").slice(0, 2));
            }}
          />
        </div>
      </div>

      <SelectField label="Trả từ" value={fromAccountId} onChange={setAccountId}>
        {fromAccounts.map((account) => (
          <NativeSelectOption key={account.id} value={account.id}>
            {account.name}
          </NativeSelectOption>
        ))}
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${formId}-first`}>Từ tháng</Label>
          <Input
            id={`${formId}-first`}
            type="month"
            className="h-11 text-base"
            value={firstMonth}
            onChange={(event) => {
              setFirstMonth(event.target.value);
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${formId}-last`}>Đến tháng</Label>
          <Input
            id={`${formId}-last`}
            type="month"
            className="h-11 text-base"
            value={lastMonth}
            onChange={(event) => {
              setLastMonth(event.target.value);
            }}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Để trống “Đến tháng” nếu trả đều mãi.</p>

      <Button
        type="submit"
        className="h-12 text-base"
        disabled={isPending || !parsed.success || !isLastMonthValid}
      >
        {isPending ? "Đang lưu…" : "Lưu"}
      </Button>
      {bill ? (
        <Button
          type="button"
          variant="outline"
          className="h-12 text-base text-destructive"
          disabled={isPending}
          onClick={() => {
            if (isStopping) run(() => onStop(bill.id), "Đã ngừng theo dõi", onDone);
            else setIsStopping(true);
          }}
        >
          {isStopping ? "Bấm lần nữa để ngừng theo dõi" : "Ngừng theo dõi"}
        </Button>
      ) : null}
    </form>
  );
}
