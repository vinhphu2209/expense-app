"use client";

import { type ReactElement, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  type CoverEnvelopeInput,
  type CoverSource,
  formatVnd,
  type MonthKey,
  mostFrom,
  negateVnd,
  type ShortItem,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type CoverFormProps = {
  month: MonthKey;
  item: ShortItem;
  /** What may still be covered: the shortfall without what plans have paid back. */
  owed: Vnd;
  sources: readonly CoverSource[];
  /** What the regular envelopes have left together; negative = overspent. */
  net: Vnd;
  onCover: (input: CoverEnvelopeInput) => Promise<ActionResult>;
  onDone: () => void;
};

export function CoverForm({
  month,
  item,
  owed,
  sources,
  net,
  onCover,
  onDone,
}: CoverFormProps): ReactElement {
  const { isPending, run } = useAction();
  const [amounts, setAmounts] = useState<Record<string, Vnd | null>>({});
  const amountOf = (id: string) => amounts[id] ?? ZERO_VND;
  const total = sumVnd(sources.map(({ envelope }) => amountOf(envelope.id)));
  const missing = subVnd(owed, total);
  // Leftovers given to a fund no longer offset the other regular envelopes at month close.
  const fromRegular = sumVnd(
    sources.filter((s) => !s.envelope.isFund).map((s) => amountOf(s.envelope.id)),
  );
  const netAfter = item.envelope.isFund ? subVnd(net, fromRegular) : net;
  const canSave =
    total > 0 &&
    missing >= 0 &&
    sources.every(({ envelope, available }) => amountOf(envelope.id) <= available);

  function setAmount(id: string, amount: Vnd | null): void {
    setAmounts((current) => ({ ...current, [id]: amount }));
  }

  return (
    <form
      className="flex min-h-0 flex-col gap-4 p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave) return;
        const input: CoverEnvelopeInput = {
          month,
          envelopeId: item.envelope.id,
          short: item.short,
          sources: sources.flatMap(({ envelope }) => {
            const amount = amountOf(envelope.id);
            return amount > 0 ? [{ envelopeId: envelope.id, amount }] : [];
          }),
        };
        run(() => onCover(input), `Đã bù ${formatVnd(total)}`, onDone);
      }}
    >
      <ul className="min-h-0 divide-y overflow-y-auto rounded-xl border">
        {sources.map(({ envelope, available }) => {
          const amount = amountOf(envelope.id);
          const isTooMuch = amount > available;
          return (
            <li key={envelope.id} className="flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{envelope.name}</p>
                <p
                  className={cn(
                    "text-xs text-muted-foreground tabular-nums",
                    isTooMuch && "text-destructive",
                  )}
                >
                  {isTooMuch
                    ? `Chỉ dùng được ${formatVnd(available)}`
                    : `Còn dùng được ${formatVnd(subVnd(available, amount))}`}
                </p>
              </div>
              <AmountInput
                aria-label={`Lấy từ ${envelope.name}`}
                placeholder="0"
                className="w-32"
                value={amounts[envelope.id] ?? null}
                onChange={(value) => {
                  setAmount(envelope.id, value);
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="h-11 px-3"
                aria-label={`Lấy tối đa từ ${envelope.name}`}
                onClick={() => {
                  setAmount(envelope.id, mostFrom(available, owed, subVnd(total, amount)));
                }}
              >
                Tối đa
              </Button>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className={cn("text-sm", missing < 0 && "text-destructive")}>
        {missing < 0
          ? `Nhiều hơn phần thiếu ${formatVnd(subVnd(total, owed))}`
          : missing > 0
            ? `Còn thiếu ${formatVnd(missing)}`
            : "Đã đủ"}
      </p>
      {item.envelope.isFund && fromRegular > 0 && netAfter < 0 ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Sau khi bù, các khoản chi thường vượt {formatVnd(negateVnd(netAfter))}. Bạn sẽ chọn cách
          bù phần này khi đóng tháng.
        </p>
      ) : null}
      <Button type="submit" className="h-12 text-base" disabled={isPending || !canSave}>
        {isPending ? "Đang lưu…" : total > 0 ? `Bù ${formatVnd(total)}` : "Bù"}
      </Button>
    </form>
  );
}
