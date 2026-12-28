import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { fundPlanText } from "@/components/shared/fund-plan-text";
import { Meter } from "@/components/shared/meter";
import { Badge } from "@/components/ui/badge";
import {
  type Envelope,
  type EnvelopeMonth,
  formatVnd,
  fundBalance,
  percentOfTotal,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type BudgetGroupProps = {
  name: string;
  rows: { envelope: Envelope; line: EnvelopeMonth }[];
};

export function BudgetGroup({ name, rows }: BudgetGroupProps): ReactElement {
  return (
    <section aria-label={name}>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{name}</h2>
      <ul className="divide-y rounded-xl border">
        {rows.map(({ envelope, line }) => {
          const isOver = line.available < 0;
          const balance = fundBalance(line.available, line.planned);
          const planText = fundPlanText(balance);
          return (
            <li key={envelope.id} className="flex flex-col gap-2 p-3">
              <div className="flex items-center gap-2">
                <EnvelopeIcon name={envelope.icon} className="size-5 shrink-0" />
                <span className="min-w-0 truncate font-medium">{envelope.name}</span>
                {envelope.isFund ? <Badge variant="secondary">Quỹ</Badge> : null}
                {line.isOverride ? <Badge variant="outline">Sửa tay</Badge> : null}
                <span
                  className={cn(
                    "ml-auto shrink-0 font-semibold tabular-nums",
                    isOver && "text-destructive",
                  )}
                >
                  {formatVnd(balance.saved)}
                </span>
              </div>
              <Meter
                percent={percentOfTotal(line.spent, line.assigned)}
                isOver={isOver}
                label={`Đã chi ${envelope.name}`}
              />
              <p className="flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
                <span>
                  Chi {formatVnd(line.spent)} / {formatVnd(line.assigned)}
                  {line.moved === 0
                    ? null
                    : ` · Chuyển ${line.moved > 0 ? "+" : ""}${formatVnd(line.moved)}`}
                </span>
                <span className="shrink-0">
                  {isOver ? "Vượt chi" : envelope.isFund ? "Số dư quỹ" : "Còn lại"}
                </span>
              </p>
              {planText === null ? null : (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {planText}
                  {line.planned === line.assigned ? null : " (cả các tháng trước chưa đóng)"}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
