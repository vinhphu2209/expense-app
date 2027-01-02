import type { ReactElement } from "react";

import {
  type Envelope,
  type EnvelopeTransfer,
  formatVnd,
  type MonthOverview,
  percentOfTotal,
  spendingRoom,
  subVnd,
  sumVnd,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import { SpendingRoomCard } from "./spending-room-card";
import type { SpendingRoomInput } from "./spending-room-text";

export type BudgetSummaryProps = {
  overview: MonthOverview;
  envelopes: Envelope[];
  transfers: EnvelopeTransfer[];
  notes: Pick<SpendingRoomInput, "isPast" | "pendingCount" | "canCover">;
};

export function BudgetSummary({
  overview,
  envelopes,
  transfers,
  notes,
}: BudgetSummaryProps): ReactElement {
  const { income, lines, carriedIn } = overview;
  const fundIds = new Set(envelopes.filter((e) => e.isFund).map((e) => e.id));
  const assigned = sumVnd(lines.map((line) => line.assigned));
  const spent = sumVnd(lines.map((line) => line.spent));
  const fundLines = lines.filter((line) => fundIds.has(line.envelopeId));
  const funds = sumVnd(fundLines.map((line) => line.assigned));
  const spentFromFunds = sumVnd(fundLines.map((line) => line.spent));
  const regular = subVnd(assigned, funds);
  const unassigned = subVnd(income, assigned);
  const shareOf = (part: typeof funds) => percentOfTotal(part, income) ?? 0;

  return (
    <section aria-label="Tổng quan" className="flex flex-col gap-3">
      {overview.isClosed ? null : (
        <SpendingRoomCard
          {...notes}
          room={spendingRoom(overview, envelopes, transfers)}
          spentFromFunds={spentFromFunds}
          carriedIn={carriedIn}
          unassigned={unassigned}
        />
      )}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border">
        {[
          { label: "Thu nhập", value: income },
          {
            label: "Đã chi",
            value: spent,
            parts:
              spentFromFunds > 0
                ? [
                    `Chi thường ${formatVnd(subVnd(spent, spentFromFunds))}`,
                    `Từ Quỹ ${formatVnd(spentFromFunds)}`,
                  ]
                : [],
          },
          { label: "Đã phân bổ", value: assigned },
          { label: "Chưa phân bổ", value: unassigned },
        ].map(({ label, value, parts = [] }) => (
          <div key={label} className="bg-background p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                "mt-0.5 text-lg font-semibold tabular-nums",
                value < 0 && "text-destructive",
              )}
            >
              {formatVnd(value)}
            </dd>
            {parts.map((part) => (
              <dd key={part} className="text-xs text-muted-foreground tabular-nums">
                {part}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        Phân bổ: chi thường {shareOf(regular)}% ({formatVnd(regular)}) ·{" "}
        <span className="inline-block">
          Quỹ {shareOf(funds)}% ({formatVnd(funds)})
        </span>
      </p>
      {carriedIn > 0 ? (
        <p className="text-sm">Tháng trước vượt chi {formatVnd(carriedIn)}, trừ vào tháng này.</p>
      ) : null}
    </section>
  );
}
