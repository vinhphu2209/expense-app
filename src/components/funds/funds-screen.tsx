import { ChevronRight, Settings2 } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { fundPlanText } from "@/components/shared/fund-plan-text";
import { Meter } from "@/components/shared/meter";
import { type Envelope, formatVnd, type FundBalance, percentOfTotal, sumVnd } from "@/lib/domain";
import { cn } from "@/lib/utils";

export type FundsScreenProps = { funds: { envelope: Envelope; balance: FundBalance }[] };

export function FundsScreen({ funds }: FundsScreenProps): ReactElement {
  const planned = sumVnd(funds.map((fund) => fund.balance.plannedLeft));
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Quỹ</h1>
        <Link
          href="/funds/settings"
          className="flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium active:bg-muted"
        >
          <Settings2 aria-hidden className="size-5" />
          Mục tiêu và tỷ lệ
        </Link>
      </header>
      <div className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Tổng các quỹ</p>
        <p className="text-2xl font-semibold tabular-nums">
          {formatVnd(sumVnd(funds.map((fund) => fund.balance.saved)))}
        </p>
        {planned > 0 ? (
          <p className="text-sm text-muted-foreground tabular-nums">
            Dự tính góp thêm {formatVnd(planned)}, tính vào số dư khi đóng tháng.
          </p>
        ) : null}
      </div>
      <ul className="divide-y rounded-xl border">
        {funds.map(({ envelope, balance }) => {
          const target = envelope.targetAmount;
          const percent = target === null ? null : percentOfTotal(balance.saved, target);
          const planText = fundPlanText(balance);
          return (
            <li key={envelope.id}>
              <Link
                href={`/funds/${envelope.id}`}
                className="flex flex-col gap-2 p-3 active:bg-muted"
              >
                <span className="flex items-center gap-2">
                  <EnvelopeIcon name={envelope.icon} className="size-5 shrink-0" />
                  <span className="min-w-0 truncate font-medium">{envelope.name}</span>
                  <span
                    className={cn(
                      "ml-auto font-semibold tabular-nums",
                      balance.saved < 0 && "text-destructive",
                    )}
                  >
                    {formatVnd(balance.saved)}
                  </span>
                  <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                </span>
                {target !== null ? (
                  <Meter percent={percent} label={`Tiến độ ${envelope.name}`} />
                ) : null}
                <span className="flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    {target === null
                      ? "Chưa đặt mục tiêu"
                      : `${percent ?? 0}% của ${formatVnd(target)}`}
                  </span>
                  <span>Nhận {String(envelope.pourPct).replace(".", ",")}% tiền dư</span>
                </span>
                {planText === null ? null : (
                  <span className="text-xs text-muted-foreground tabular-nums">{planText}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
