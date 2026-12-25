import type { ReactElement } from "react";

import { type Envelope, formatVnd, type MonthClosePlan } from "@/lib/domain";
import { cn } from "@/lib/utils";

export type ClosePreviewProps = { plan: MonthClosePlan; envelopes: Envelope[] };

/** Fund balances before and after the close, with anything that is not covered. */
export function ClosePreview({ plan, envelopes }: ClosePreviewProps): ReactElement {
  const byId = new Map(envelopes.map((envelope) => [envelope.id, envelope]));
  const rows = envelopes.flatMap((envelope) => {
    const fund = plan.funds.find((item) => item.envelopeId === envelope.id);
    if (!fund || (byId.get(envelope.id)?.isArchived && fund.change === 0)) return [];
    return [{ envelope, fund }];
  });
  return (
    <section aria-labelledby="preview" className="flex flex-col gap-3">
      <h2 id="preview" className="font-medium">
        Các quỹ sau khi đóng tháng
      </h2>
      <ul className="divide-y rounded-xl border">
        {rows.map(({ envelope, fund }) => (
          <li key={envelope.id} className="flex items-center justify-between gap-3 p-3">
            <span className="min-w-0">
              <span className="block truncate font-medium">{envelope.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                Trước {formatVnd(fund.before)}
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
      {plan.uncovered > 0 ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm">
          Còn thiếu {formatVnd(plan.uncovered)} nên chưa đóng tháng được. Bạn chọn quỹ khác, hoặc
          chuyển sang tháng sau.
        </p>
      ) : null}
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
