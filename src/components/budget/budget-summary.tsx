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
  const funds = sumVnd(lines.filter((l) => fundIds.has(l.envelopeId)).map((l) => l.assigned));
  const regular = subVnd(assigned, funds);
  const unassigned = subVnd(income, assigned);
  const shareOf = (part: typeof funds) => percentOfTotal(part, income) ?? 0;

  return (
    <section aria-label="Tổng quan" className="flex flex-col gap-3">
      {overview.isClosed ? null : (
        <SpendingRoomCard
          {...notes}
          room={spendingRoom(overview, envelopes, transfers)}
          carriedIn={carriedIn}
          unassigned={unassigned}
        />
      )}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border">
        {[
          { label: "Thu nhập", value: income },
          { label: "Đã chi", value: spent },
          { label: "Đã phân bổ", value: assigned },
          { label: "Chưa phân bổ", value: unassigned },
        ].map(({ label, value }) => (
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
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        Chi thường {shareOf(regular)}% ({formatVnd(regular)}) · Quỹ {shareOf(funds)}% (
        {formatVnd(funds)})
      </p>
      {carriedIn > 0 ? (
        <p className="text-sm">Tháng trước vượt chi {formatVnd(carriedIn)}, trừ vào tháng này.</p>
      ) : null}
    </section>
  );
}
