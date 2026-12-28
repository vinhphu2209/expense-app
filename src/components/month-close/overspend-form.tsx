"use client";

import { Plus, X } from "lucide-react";
import { type ReactElement, useId } from "react";

import { SelectField } from "@/components/bills/select-field";
import { AmountInput } from "@/components/shared/amount-input";
import { monthLabel } from "@/components/shared/month-label";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelectOption } from "@/components/ui/native-select";
import {
  addMonths,
  type Envelope,
  formatVnd,
  type MonthKey,
  monthsToPay,
  subVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import {
  areRowsValid,
  fillUp,
  leftToCover,
  limitOf,
  type Limits,
  type PartKind,
  type PartRow,
} from "./overspend-rows";

const titles: Record<PartKind, string> = {
  fund: "Lấy từ quỹ",
  loan: "Mượn quỹ, trả góp",
  budget: "Giảm ngân sách tháng sau",
  next_month: "Chuyển sang tháng sau",
};
const kinds: PartKind[] = ["loan", "budget", "fund", "next_month"];

export type OverspendFormProps = {
  month: MonthKey;
  /** The whole overspending. */
  missing: Vnd;
  rows: PartRow[];
  envelopes: readonly Envelope[];
  limits: Limits;
  onChange: (rows: PartRow[]) => void;
};

/** Divides the overspending over several ways to cover it (ADR-0026). */
export function OverspendForm({
  month,
  missing,
  rows,
  envelopes,
  limits,
  onChange,
}: OverspendFormProps): ReactElement {
  const active = envelopes.filter((envelope) => !envelope.isArchived);
  const funds = active.filter(
    ({ id, isFund }) => isFund && (limits.balances.get(id) ?? ZERO_VND) > 0,
  );
  const regular = active.filter(({ isFund }) => !isFund);
  const left = leftToCover(missing, rows);
  const isComplete = areRowsValid(rows, limits);

  function add(kind: PartKind): void {
    const row: PartRow = {
      key: crypto.randomUUID(),
      kind,
      fundId: "",
      envelopeId: "",
      amount: null,
      monthly: null,
    };
    // The other kinds get their amount when the fund or envelope is chosen.
    onChange([
      ...rows,
      kind === "next_month" ? { ...row, amount: fillUp(row, rows, missing, limits) } : row,
    ]);
  }

  function update(key: string, changes: Partial<PartRow>): void {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  }

  /** Choosing where the money comes from fills in what is still missing. */
  function choose(row: PartRow, changes: Partial<PartRow>): void {
    const next = { ...row, ...changes };
    update(row.key, {
      ...changes,
      amount: next.amount ?? fillUp(next, rows, missing, limits),
    });
  }

  return (
    <section aria-label="Các cách bù" className="flex flex-col gap-3">
      {rows.map((row, index) => (
        <PartFields
          key={row.key}
          index={index}
          month={month}
          row={row}
          funds={row.fundId === "" ? funds : withCurrent(funds, active, row.fundId)}
          regular={regular}
          limit={limitOf(row, rows, limits)}
          limits={limits}
          onUpdate={(changes) => {
            update(row.key, changes);
          }}
          onChoose={(changes) => {
            choose(row, changes);
          }}
          onFill={() => {
            update(row.key, { amount: fillUp(row, rows, missing, limits) });
          }}
          onRemove={() => {
            onChange(rows.filter((other) => other.key !== row.key));
          }}
        />
      ))}
      <p
        aria-live="polite"
        className={cn(
          "rounded-lg bg-muted px-3 py-2 text-sm font-medium tabular-nums",
          left < 0 && "bg-destructive/10 text-destructive",
        )}
      >
        {left > 0
          ? `Còn thiếu ${formatVnd(left)}`
          : left < 0
            ? `Nhiều hơn phần vượt chi ${formatVnd(subVnd(ZERO_VND, left))}`
            : isComplete
              ? "Đã đủ"
              : "Điền nốt các ô còn trống hoặc sửa số chưa hợp lệ ở trên"}
      </p>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Thêm cách bù</p>
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((kind) => (
            <Button
              key={kind}
              type="button"
              variant="outline"
              className="h-auto min-h-12 justify-start gap-2 px-3 text-left whitespace-normal"
              disabled={
                ((kind === "fund" || kind === "loan") && funds.length === 0) ||
                (kind === "next_month" && rows.some((row) => row.kind === kind))
              }
              onClick={() => {
                add(kind);
              }}
            >
              <Plus aria-hidden className="size-4 shrink-0" />
              {titles[kind]}
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Keeps the chosen fund in the list, also when its balance has become zero meanwhile. */
function withCurrent(
  funds: readonly Envelope[],
  all: readonly Envelope[],
  currentId: string,
): readonly Envelope[] {
  return all.filter(({ id }) => id === currentId || funds.some((fund) => fund.id === id));
}

type PartFieldsProps = {
  index: number;
  month: MonthKey;
  row: PartRow;
  funds: readonly Envelope[];
  regular: readonly Envelope[];
  /** The most this row can give; null = no limit. */
  limit: Vnd | null;
  limits: Limits;
  onUpdate: (changes: Partial<PartRow>) => void;
  onChoose: (changes: Partial<PartRow>) => void;
  onFill: () => void;
  onRemove: () => void;
};

function PartFields({
  index,
  month,
  row,
  funds,
  regular,
  limit,
  limits,
  onUpdate,
  onChoose,
  onFill,
  onRemove,
}: PartFieldsProps): ReactElement {
  const id = useId();
  const { kind, fundId, envelopeId, amount, monthly } = row;
  const hasFund = kind === "fund" || kind === "loan";
  const hasSource = hasFund ? fundId !== "" : kind === "budget" ? envelopeId !== "" : true;
  const isTooMuch = hasSource && limit !== null && amount !== null && amount > limit;
  const firstLabel = monthLabel(addMonths(month, 1)).toLowerCase();

  return (
    <div
      role="group"
      aria-label={`Cách ${index + 1}: ${titles[kind]}`}
      className="flex flex-col gap-3 rounded-xl border p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">{titles[kind]}</p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-my-1 -mr-1 size-11"
          aria-label={`Bỏ cách ${index + 1}`}
          onClick={onRemove}
        >
          <X aria-hidden className="size-4" />
        </Button>
      </div>
      {hasFund ? (
        <SelectField
          label="Quỹ"
          value={fundId}
          onChange={(value) => {
            onChoose({ fundId: value });
          }}
        >
          {fundId === "" ? <NativeSelectOption value="">Chọn quỹ</NativeSelectOption> : null}
          {funds.map((fund) => (
            <NativeSelectOption key={fund.id} value={fund.id}>
              {fund.name} · dùng được {formatVnd(limits.balances.get(fund.id) ?? ZERO_VND)}
            </NativeSelectOption>
          ))}
        </SelectField>
      ) : null}
      {kind === "budget" ? (
        <SelectField
          label={`Giảm ngân sách ${firstLabel} của`}
          value={envelopeId}
          onChange={(value) => {
            onChoose({ envelopeId: value });
          }}
        >
          {envelopeId === "" ? (
            <NativeSelectOption value="">Chọn danh mục</NativeSelectOption>
          ) : null}
          {regular.map((envelope) => (
            <NativeSelectOption key={envelope.id} value={envelope.id}>
              {envelope.name} · {formatVnd(limits.budgets.get(envelope.id) ?? ZERO_VND)}
            </NativeSelectOption>
          ))}
        </SelectField>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-amount`}>{kind === "loan" ? "Số tiền mượn" : "Số tiền"}</Label>
        <div className="flex gap-2">
          <AmountInput
            id={`${id}-amount`}
            placeholder="0"
            value={amount}
            onChange={(value) => {
              onUpdate({ amount: value });
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3"
            disabled={!hasSource}
            onClick={onFill}
          >
            Phần còn thiếu
          </Button>
        </div>
        {isTooMuch ? (
          <p className="text-sm text-destructive">Chỉ lấy được {formatVnd(limit)}</p>
        ) : null}
      </div>
      {kind === "loan" ? (
        <>
          <div className="grid grid-cols-2 items-end gap-3">
            <SelectField
              label="Trả từ ngân sách của"
              value={envelopeId}
              onChange={(value) => {
                onUpdate({ envelopeId: value });
              }}
            >
              {envelopeId === "" ? (
                <NativeSelectOption value="">Chọn danh mục</NativeSelectOption>
              ) : null}
              {regular.map((envelope) => (
                <NativeSelectOption key={envelope.id} value={envelope.id}>
                  {envelope.name}
                </NativeSelectOption>
              ))}
            </SelectField>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-monthly`}>Mỗi tháng</Label>
              <AmountInput
                id={`${id}-monthly`}
                placeholder="0"
                value={monthly}
                onChange={(value) => {
                  onUpdate({ monthly: value });
                }}
              />
            </div>
          </div>
          <LoanNote amount={amount} monthly={monthly} firstLabel={firstLabel} />
        </>
      ) : null}
    </div>
  );
}

type LoanNoteProps = { amount: Vnd | null; monthly: Vnd | null; firstLabel: string };

function LoanNote({ amount, monthly, firstLabel }: LoanNoteProps): ReactElement | null {
  if (amount === null || monthly === null || amount <= 0 || monthly <= 0) return null;
  if (monthly > amount) {
    return <p className="text-sm text-destructive">Số mỗi tháng lớn hơn số tiền mượn</p>;
  }
  return (
    <p className="text-sm text-muted-foreground">
      Bắt đầu từ {firstLabel}, trả xong sau {monthsToPay(amount, monthly)} tháng.
    </p>
  );
}
