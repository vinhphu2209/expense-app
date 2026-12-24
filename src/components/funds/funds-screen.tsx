import { ChevronRight, Settings2 } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { Meter } from "@/components/shared/meter";
import { monthLabel } from "@/components/shared/month-label";
import {
  type Envelope,
  formatVnd,
  type MonthKey,
  percentOfTotal,
  sumVnd,
  type Vnd,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type FundsScreenProps = { month: MonthKey; funds: { envelope: Envelope; balance: Vnd }[] };

export function FundsScreen({ month, funds }: FundsScreenProps): ReactElement {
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
          {formatVnd(sumVnd(funds.map((fund) => fund.balance)))}
        </p>
        <p className="text-sm text-muted-foreground">
          Đã gồm phần góp {monthLabel(month).toLowerCase()}
        </p>
      </div>
      <ul className="divide-y rounded-xl border">
        {funds.map(({ envelope, balance }) => {
          const target = envelope.targetAmount;
          const percent = target === null ? null : percentOfTotal(balance, target);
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
                      balance < 0 && "text-destructive",
                    )}
                  >
                    {formatVnd(balance)}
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
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
