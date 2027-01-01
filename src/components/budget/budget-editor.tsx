"use client";

import { type ReactElement, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { monthLabel } from "@/components/shared/month-label";
import { PctInput } from "@/components/shared/pct-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  assignedAmount,
  assignedPct,
  type Envelope,
  formatVnd,
  type MonthOverview,
  type SaveBudgetInput,
  subVnd,
  sumPct,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type BudgetEditorProps = {
  overview: MonthOverview;
  envelopes: Envelope[];
  onSave: (input: SaveBudgetInput) => Promise<ActionResult>;
  onClose: () => void;
};

type Line = { envelopeId: string; pct: number; overrideAmount: Vnd | null };

export function BudgetEditor({
  overview,
  envelopes,
  onSave,
  onClose,
}: BudgetEditorProps): ReactElement {
  const { isPending, run } = useAction();
  const [income, setIncome] = useState<Vnd | null>(overview.income > 0 ? overview.income : null);
  const [lines, setLines] = useState<Line[]>(() =>
    envelopes.map((envelope) => {
      const line = overview.lines.find((item) => item.envelopeId === envelope.id);
      return {
        envelopeId: envelope.id,
        pct: line?.pct ?? 0,
        overrideAmount: line?.isOverride ? line.assigned : null,
      };
    }),
  );
  const plannedIncome = income ?? ZERO_VND;
  const assigned = sumVnd(lines.map((line) => assignedAmount(plannedIncome, line)));
  const rest = subVnd(plannedIncome, assigned);
  // Percentages of typed amounts are rounded, so a complete budget can be 0.01 off.
  const isComplete = plannedIncome > 0 && rest === 0;
  const total = isComplete ? 100 : sumPct(lines.map((line) => assignedPct(plannedIncome, line)));
  const change = (envelopeId: string, values: Partial<Line>) => {
    setLines((current) =>
      current.map((line) => (line.envelopeId === envelopeId ? { ...line, ...values } : line)),
    );
  };

  return (
    <form
      className="flex flex-col gap-5 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => onSave({ month: overview.month, income: plannedIncome, lines }),
          "Đã lưu ngân sách",
          onClose,
        );
      }}
    >
      <h1 className="text-lg font-semibold">
        Ngân sách {monthLabel(overview.month).toLowerCase()}
      </h1>
      <div className="flex flex-col gap-2">
        <Label htmlFor="income">Thu nhập thực nhận</Label>
        <AmountInput id="income" value={income} onChange={setIncome} placeholder="0" />
      </div>
      <p className="text-sm text-muted-foreground">
        Gõ phần trăm hoặc số tiền, ô còn lại tự tính theo thu nhập.
      </p>
      <ul className="divide-y rounded-xl border">
        {envelopes.map((envelope, index) => {
          const line = lines[index];
          if (!line) return null;
          return (
            <li key={envelope.id} className="flex items-center gap-2 p-3">
              <span className="min-w-0 flex-1 text-sm font-medium">
                {envelope.name}
                {envelope.isFund ? (
                  <span className="block text-xs font-normal text-muted-foreground">Quỹ</span>
                ) : null}
              </span>
              <PctInput
                className="w-18"
                aria-label={`Phần trăm ${envelope.name}`}
                value={assignedPct(plannedIncome, line)}
                onChange={(pct) => {
                  change(envelope.id, { pct, overrideAmount: null });
                }}
              />
              <span aria-hidden className="text-sm">
                %
              </span>
              <AmountInput
                className="w-32"
                aria-label={`Số tiền ${envelope.name}`}
                value={line.overrideAmount}
                placeholder={formatVnd(assignedAmount(plannedIncome, line)).replace("đ", "")}
                onChange={(overrideAmount) => {
                  change(envelope.id, { overrideAmount });
                }}
              />
            </li>
          );
        })}
      </ul>
      <div className="rounded-xl bg-muted p-3 text-sm" aria-live="polite">
        <p className={cn("font-medium", total !== 100 && "text-destructive")}>
          Tổng {String(total).replace(".", ",")}%{total === 100 ? "" : " (nên là 100%)"}
        </p>
        <p className="tabular-nums">
          {rest < 0 ? "Phân bổ vượt thu nhập" : "Chưa phân bổ"}: {formatVnd(rest).replace("-", "")}
        </p>
      </div>
      <div className="flex gap-3">
        <Button type="button" variant="outline" className="h-12 flex-1 text-base" onClick={onClose}>
          Hủy
        </Button>
        <Button type="submit" className="h-12 flex-1 text-base" disabled={isPending}>
          {isPending ? "Đang lưu…" : "Lưu"}
        </Button>
      </div>
    </form>
  );
}
