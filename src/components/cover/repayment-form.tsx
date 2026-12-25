"use client";

import { type ReactElement, useId, useState } from "react";

import { SelectField } from "@/components/bills/select-field";
import { AmountInput } from "@/components/shared/amount-input";
import { monthLabel } from "@/components/shared/month-label";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelectOption } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  addMonths,
  type Debt,
  type Envelope,
  formatVnd,
  type MonthKey,
  monthsToPay,
  nextBudget,
  positiveVnd,
  type Repayment,
  type StartRepaymentInput,
  subVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type RepaymentFormProps = {
  month: MonthKey;
  debt: Debt;
  envelopes: readonly Envelope[];
  /** What each envelope gets next month. */
  contributions: ReadonlyMap<string, Vnd>;
  repayments: readonly Repayment[];
  onStart: (input: StartRepaymentInput) => Promise<ActionResult>;
  onDone: () => void;
};

export function RepaymentForm({
  month,
  debt,
  envelopes,
  contributions,
  repayments,
  onStart,
  onDone,
}: RepaymentFormProps): ReactElement {
  const formId = useId();
  const { isPending, run } = useAction();
  // One id per opened form: sending it twice does not start two plans.
  const [id] = useState(() => crypto.randomUUID());
  const payers = envelopes.filter((e) => !e.isArchived && e.id !== debt.fundId);
  const [payerId, setPayerId] = useState(
    () => payers.find((e) => e.id === debt.coveredId)?.id ?? "",
  );
  const [total, setTotal] = useState<Vnd | null>(debt.owed);
  const [monthly, setMonthly] = useState<Vnd | null>(null);

  const isTooMuch = total !== null && total > debt.owed;
  const isValid =
    payerId !== "" &&
    total !== null &&
    total > 0 &&
    !isTooMuch &&
    monthly !== null &&
    monthly > 0 &&
    monthly <= total;
  const months = isValid ? monthsToPay(total, monthly) : null;
  const payer = payers.find((e) => e.id === payerId);
  const budget = nextBudget(payerId, contributions, repayments);
  const left = subVnd(budget, monthly ?? ZERO_VND);
  const firstLabel = monthLabel(addMonths(month, 1)).toLowerCase();

  return (
    <form
      className="flex flex-col gap-4 p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isValid) return;
        const input: StartRepaymentInput = {
          id,
          month,
          payerId,
          fundId: debt.fundId,
          coveredId: debt.coveredId,
          total,
          monthly,
        };
        run(() => onStart(input), `Đã đặt trả dần từ ${firstLabel}`, onDone);
      }}
    >
      <SelectField label="Trích từ ngân sách của" value={payerId} onChange={setPayerId}>
        {payerId === "" ? <NativeSelectOption value="">Chọn danh mục</NativeSelectOption> : null}
        {payers.map((envelope) => (
          <NativeSelectOption key={envelope.id} value={envelope.id}>
            {envelope.name}
          </NativeSelectOption>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-total`}>Tổng cần trả</Label>
          <AmountInput id={`${formId}-total`} value={total} onChange={setTotal} placeholder="0" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-monthly`}>Mỗi tháng</Label>
          <AmountInput
            id={`${formId}-monthly`}
            value={monthly}
            onChange={setMonthly}
            placeholder="0"
          />
        </div>
      </div>
      <div aria-live="polite" className="flex min-h-10 flex-col gap-1 text-sm">
        {isTooMuch ? (
          <p className="text-destructive">Tối đa {formatVnd(debt.owed)}</p>
        ) : monthly !== null && total !== null && monthly > total ? (
          <p className="text-destructive">Số mỗi tháng lớn hơn tổng cần trả</p>
        ) : months !== null ? (
          <>
            <p className="font-medium">Trả xong sau {months} tháng</p>
            {payer && !payer.isFund ? (
              <p className={cn("text-muted-foreground", left < 0 && "text-destructive")}>
                {left < 0
                  ? `Ngân sách ${payer.name} ${firstLabel} chỉ có ${formatVnd(positiveVnd(budget))}, không đủ để trả`
                  : `Ngân sách ${payer.name} ${firstLabel} còn ${formatVnd(left)} sau khi trả`}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      <Button type="submit" className="h-12 text-base" disabled={isPending || !isValid}>
        {isPending ? "Đang lưu…" : "Bắt đầu trả dần"}
      </Button>
    </form>
  );
}
