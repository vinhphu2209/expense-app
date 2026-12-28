import type { ReactElement } from "react";

import { monthLabel } from "@/components/shared/month-label";
import {
  addMonths,
  type Envelope,
  formatVnd,
  fundBalance,
  minVnd,
  type MonthClosePlan,
  type MonthKey,
  monthsToPay,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type ClosePreviewProps = {
  month: MonthKey;
  plan: MonthClosePlan;
  envelopes: Envelope[];
  /** What every envelope has to spend next month, before this close. */
  budgets: ReadonlyMap<string, Vnd>;
  /** Planned fund contributions, which this close makes final. */
  planned: ReadonlyMap<string, Vnd>;
  /** The form of a combination shows by itself what is still missing. */
  isCombined: boolean;
};

/** Fund balances and next month's budgets after the close, with anything that is not covered. */
export function ClosePreview({
  month,
  plan,
  envelopes,
  budgets,
  planned,
  isCombined,
}: ClosePreviewProps): ReactElement {
  const byId = new Map(envelopes.map((envelope) => [envelope.id, envelope]));
  const rows = envelopes.flatMap((envelope) => {
    const fund = plan.funds.find((item) => item.envelopeId === envelope.id);
    if (!fund || (byId.get(envelope.id)?.isArchived && fund.change === 0)) return [];
    const now = fundBalance(fund.before, planned.get(envelope.id) ?? ZERO_VND);
    return [{ envelope, fund, now }];
  });
  const lowered = envelopes.flatMap((envelope) => {
    const taken = sumVnd([
      ...plan.cuts.filter((cut) => cut.envelopeId === envelope.id).map((cut) => cut.amount),
      ...plan.loans
        .filter((loan) => loan.payerId === envelope.id)
        .map((loan) => minVnd(loan.monthly, loan.amount)),
    ]);
    if (taken === 0) return [];
    const before = budgets.get(envelope.id) ?? ZERO_VND;
    return [{ envelope, before, after: subVnd(before, taken) }];
  });
  const nextLabel = monthLabel(addMonths(month, 1)).toLowerCase();
  return (
    <section aria-labelledby="preview" className="flex flex-col gap-3">
      <h2 id="preview" className="font-medium">
        Các quỹ sau khi đóng tháng
      </h2>
      <ul className="divide-y rounded-xl border">
        {rows.map(({ envelope, fund, now }) => (
          <li key={envelope.id} className="flex items-center justify-between gap-3 p-3">
            <span className="min-w-0">
              <span className="block truncate font-medium">{envelope.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                Trước {formatVnd(now.saved)}
                {now.plannedLeft > 0
                  ? ` · ${now.plannedLeft < now.planned ? "Phần góp còn lại" : "Góp"} ${formatVnd(now.plannedLeft)}`
                  : null}
              </span>
            </span>
            <span className="text-right tabular-nums">
              <span className="block font-semibold">{formatVnd(fund.after)}</span>
              <span
                className={cn(
                  "text-xs",
                  fund.change < 0 ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {fund.change > 0 ? "+" : ""}
                {formatVnd(fund.change)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {plan.uncovered > 0 && !isCombined ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm">
          Còn thiếu {formatVnd(plan.uncovered)} nên chưa đóng tháng được. Bạn chọn quỹ khác, hoặc
          kết hợp nhiều cách.
        </p>
      ) : null}
      {lowered.length > 0 ? (
        <>
          <h2 className="font-medium">Ngân sách {nextLabel}</h2>
          <ul className="divide-y rounded-xl border">
            {lowered.map(({ envelope, before, after }) => (
              <li key={envelope.id} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{envelope.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Trước {formatVnd(before)}
                  </span>
                </span>
                <span className={cn("font-semibold tabular-nums", after < 0 && "text-destructive")}>
                  {formatVnd(after)}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {plan.loans.map((loan, index) => (
        <p key={index} className="rounded-lg bg-muted px-3 py-2 text-sm">
          {byId.get(loan.payerId)?.name} trả {byId.get(loan.fundId)?.name} {formatVnd(loan.monthly)}{" "}
          mỗi tháng, xong sau {monthsToPay(loan.amount, loan.monthly)} tháng.
        </p>
      ))}
      {plan.carriedOut > 0 ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Tháng sau sẽ bị trừ {formatVnd(plan.carriedOut)}.
        </p>
      ) : null}
      {plan.unassigned > 0 ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Còn {formatVnd(plan.unassigned)} không chia vào quỹ nào.
        </p>
      ) : null}
    </section>
  );
}
