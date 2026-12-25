import type { ReactElement } from "react";

import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
import { SetBalanceForm } from "@/components/shared/set-balance-form";
import {
  type ActionResult,
  type Envelope,
  formatVnd,
  type MonthKey,
  type SetBalanceInput,
  type Vnd,
} from "@/lib/domain";

export type FundDetailScreenProps = {
  envelope: Envelope;
  balance: Vnd;
  /** The balance includes this month's contribution. */
  month: MonthKey;
  history: { month: MonthKey; assigned: Vnd; spent: Vnd; moved: Vnd }[];
  onSetBalance: (input: SetBalanceInput) => Promise<ActionResult>;
};

export function FundDetailScreen({
  envelope,
  balance,
  month: balanceMonth,
  history,
  onSetBalance,
}: FundDetailScreenProps): ReactElement {
  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <BackHeader title={envelope.name} href="/funds" />
      <div className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Số dư</p>
        <p className="text-2xl font-semibold tabular-nums">{formatVnd(balance)}</p>
        <p className="text-sm text-muted-foreground">
          Đã gồm phần góp {monthLabel(balanceMonth).toLowerCase()}
        </p>
        {envelope.targetAmount !== null ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Mục tiêu {formatVnd(envelope.targetAmount)}
          </p>
        ) : null}
      </div>
      <section aria-labelledby="history">
        <h2 id="history" className="mb-2 font-medium">
          Lịch sử theo tháng
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có thay đổi nào.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {history.map(({ month, assigned, spent, moved }) => (
              <li key={month} className="p-3 text-sm">
                <p className="font-medium">{monthLabel(month)}</p>
                <dl className="mt-1 grid grid-cols-3 gap-2 text-xs tabular-nums">
                  {[
                    { label: "Góp", value: assigned },
                    { label: "Chi", value: spent },
                    { label: "Điều chỉnh", value: moved },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd>{formatVnd(value)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Đặt lại số dư" className="rounded-xl border p-4">
        <SetBalanceForm
          key={balance}
          id={envelope.id}
          balance={balance}
          label="Đặt lại số dư"
          hint="Dùng khi mới bắt đầu hoặc khi số dư thực tế khác. Phần chênh lệch được ghi vào mục Điều chỉnh."
          onSave={onSetBalance}
        />
      </section>
    </div>
  );
}
