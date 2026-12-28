"use client";

import { Pencil } from "lucide-react";
import { type ReactElement, useState } from "react";

import { CoverLink } from "@/components/cover/cover-link";
import { MonthNav } from "@/components/shared/month-nav";
import { Button } from "@/components/ui/button";
import type {
  ActionResult,
  Envelope,
  EnvelopeTransfer,
  MonthOverview,
  SaveBudgetInput,
} from "@/lib/domain";

import { BudgetEditor } from "./budget-editor";
import { BudgetGroup } from "./budget-group";
import { BudgetSummary } from "./budget-summary";

export type BudgetScreenProps = {
  overview: MonthOverview;
  /** Envelopes and funds below zero that can be covered now. */
  shortCount: number;
  envelopes: Envelope[];
  transfers: EnvelopeTransfer[];
  /** Expenses of the month without an envelope. */
  pendingCount: number;
  /** The month is over, closed or not. */
  isPast: boolean;
  onSave: (input: SaveBudgetInput) => Promise<ActionResult>;
};

export function BudgetScreen({
  overview,
  shortCount,
  envelopes,
  transfers,
  pendingCount,
  isPast,
  onSave,
}: BudgetScreenProps): ReactElement {
  const [isEditing, setIsEditing] = useState(false);
  if (isEditing) {
    return (
      <BudgetEditor
        overview={overview}
        envelopes={envelopes.filter((envelope) => !envelope.isArchived)}
        onSave={onSave}
        onClose={() => setIsEditing(false)}
      />
    );
  }

  const lineById = new Map(overview.lines.map((line) => [line.envelopeId, line]));
  // An archived envelope is shown only in months that used it.
  const rows = envelopes.flatMap((envelope) => {
    const line = lineById.get(envelope.id);
    if (!line) return [];
    const isUsed = line.assigned !== 0 || line.spent !== 0 || line.moved !== 0;
    return envelope.isArchived && !isUsed ? [] : [{ envelope, line }];
  });
  const groupNames = [...new Set(rows.map((row) => row.envelope.groupName))];

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <MonthNav month={overview.month} path="/budget" />
      <BudgetSummary
        overview={overview}
        envelopes={envelopes}
        transfers={transfers}
        notes={{ isPast, pendingCount, canCover: shortCount > 0 }}
      />
      <CoverLink count={shortCount} />
      {overview.isClosed ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Tháng này đã đóng nên không sửa được ngân sách.
        </p>
      ) : (
        <Button
          variant="outline"
          className="h-11 text-base"
          onClick={() => {
            setIsEditing(true);
          }}
        >
          <Pencil aria-hidden />
          Sửa ngân sách
        </Button>
      )}
      {groupNames.map((name) => (
        <BudgetGroup
          key={name}
          name={name}
          rows={rows.filter((row) => row.envelope.groupName === name)}
        />
      ))}
    </div>
  );
}
