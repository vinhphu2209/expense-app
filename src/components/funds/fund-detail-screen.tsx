import type { ReactElement } from "react";

import { BackHeader } from "@/components/shared/back-header";
import { fundPlanText } from "@/components/shared/fund-plan-text";
import { monthLabel } from "@/components/shared/month-label";
import { SetBalanceForm } from "@/components/shared/set-balance-form";
import {
  type ActionResult,
  type Envelope,
  formatVnd,
  type FundBalance,
  type MonthKey,
  type SetBalanceInput,
  type Vnd,
} from "@/lib/domain";

export type FundDetailScreenProps = {
  envelope: Envelope;
  balance: FundBalance;
  history: { month: MonthKey; assigned: Vnd; spent: Vnd; moved: Vnd; isPlanned: boolean }[];
  onSetBalance: (input: SetBalanceInput) => Promise<ActionResult>;
};

export function FundDetailScreen({
  envelope,
  balance,
  history,
  onSetBalance,
}: FundDetailScreenProps): ReactElement {
  const planText = fundPlanText(balance);
  // Money above zero can only stand on top of the whole plan (totalWithSaved).
  const refill =
    balance.plannedLeft < balance.planned
      ? ` Nếu nhập số lớn hơn 0, phần dự tính góp ${formatVnd(balance.planned)} sẽ được tính lại từ đầu.`
      : "";
  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <BackHeader title={envelope.name} href="/funds" />
      <div className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Số dư</p>
        <p className="text-2xl font-semibold tabular-nums">{formatVnd(balance.saved)}</p>
        {planText === null ? null : (
          <p className="text-sm text-muted-foreground tabular-nums">
            {planText}. Phần góp chỉ tính vào số dư khi đóng tháng.
          </p>
        )}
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
            {history.map(({ month, assigned, spent, moved, isPlanned }) => (
              <li key={month} className="p-3 text-sm">
                <p className="font-medium">{monthLabel(month)}</p>
                <dl className="mt-1 grid grid-cols-3 gap-2 text-xs tabular-nums">
                  {[
                    { label: isPlanned ? "Dự tính góp" : "Góp", value: assigned },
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
          key={balance.saved}
          id={envelope.id}
          balance={balance.saved}
          label="Đặt lại số dư"
          hint={`Dùng khi mới bắt đầu hoặc khi số dư thực tế khác. Không gồm phần dự tính góp. Phần chênh lệch được ghi vào mục Điều chỉnh.${refill}`}
          onSave={onSetBalance}
        />
      </section>
    </div>
  );
}
