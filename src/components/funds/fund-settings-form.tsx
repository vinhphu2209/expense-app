"use client";

import { type ReactElement, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { BackHeader } from "@/components/shared/back-header";
import { PctInput } from "@/components/shared/pct-input";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  type Envelope,
  type FundSettingsInput,
  sumPct,
  type Vnd,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type FundSettingsFormProps = {
  funds: Envelope[];
  onSave: (input: FundSettingsInput[]) => Promise<ActionResult>;
};

type Row = { envelopeId: string; targetAmount: Vnd | null; pourPct: number };

export function FundSettingsForm({ funds, onSave }: FundSettingsFormProps): ReactElement {
  const { isPending, run } = useAction();
  const [rows, setRows] = useState<Row[]>(() =>
    funds.map(({ id, targetAmount, pourPct }) => ({ envelopeId: id, targetAmount, pourPct })),
  );
  const total = sumPct(rows.map((row) => row.pourPct));
  const change = (envelopeId: string, values: Partial<Row>) => {
    setRows((current) =>
      current.map((row) => (row.envelopeId === envelopeId ? { ...row, ...values } : row)),
    );
  };
  return (
    <form
      className="flex flex-col gap-5 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        // An empty target means none; zero is not a target.
        const input = rows.map((row) => ({ ...row, targetAmount: row.targetAmount || null }));
        run(() => onSave(input), "Đã lưu cài đặt quỹ");
      }}
    >
      <BackHeader title="Mục tiêu và tỷ lệ" href="/funds" />
      <p className="text-sm text-muted-foreground">
        Tỷ lệ cho biết mỗi quỹ nhận bao nhiêu phần trăm tiền dư khi đóng tháng.
      </p>
      <ul className="divide-y rounded-xl border">
        {funds.map((fund, index) => {
          const row = rows[index];
          if (!row) return null;
          return (
            <li key={fund.id} className="flex flex-col gap-2 p-3">
              <span className="font-medium">{fund.name}</span>
              <span className="flex items-center gap-2">
                <AmountInput
                  className="flex-1"
                  aria-label={`Mục tiêu ${fund.name}`}
                  placeholder="Không có mục tiêu"
                  value={row.targetAmount}
                  onChange={(targetAmount) => {
                    change(fund.id, { targetAmount });
                  }}
                />
                <PctInput
                  className="w-20"
                  aria-label={`Tỷ lệ ${fund.name}`}
                  value={row.pourPct}
                  onChange={(pourPct) => {
                    change(fund.id, { pourPct });
                  }}
                />
                <span aria-hidden className="text-sm">
                  %
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p
        className={cn("text-sm font-medium", total !== 100 && "text-destructive")}
        aria-live="polite"
      >
        Tổng tỷ lệ {String(total).replace(".", ",")}%
        {total === 100 ? "" : " (nên là 100%; app sẽ chia theo tỷ trọng)"}
      </p>
      <Button type="submit" className="h-12 text-base" disabled={isPending}>
        {isPending ? "Đang lưu…" : "Lưu"}
      </Button>
    </form>
  );
}
