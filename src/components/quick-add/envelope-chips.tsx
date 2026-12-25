"use client";

import { LayoutGrid } from "lucide-react";
import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import type { Envelope } from "@/lib/domain";
import { cn } from "@/lib/utils";

import { pickTopEnvelopes } from "./quick-add-logic";

export type EnvelopeChipsProps = {
  envelopes: readonly Envelope[];
  suggestedEnvelopeIds: readonly string[];
  selectedId: string | null;
  /** How many suggestions to show. */
  limit: number;
  disabled?: boolean;
  onSelect: (envelopeId: string) => void;
  onOpenAll: () => void;
};

export function EnvelopeChips({
  envelopes,
  suggestedEnvelopeIds,
  selectedId,
  limit,
  disabled = false,
  onSelect,
  onOpenAll,
}: EnvelopeChipsProps): ReactElement {
  if (envelopes.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-3 py-3 text-center text-sm text-muted-foreground">
        Chưa có danh mục chi tiêu nào.
      </p>
    );
  }

  const topEnvelopes = pickTopEnvelopes(envelopes, suggestedEnvelopeIds, limit);
  const selectedOutsideTop =
    selectedId !== null && !topEnvelopes.some((envelope) => envelope.id === selectedId)
      ? (envelopes.find((envelope) => envelope.id === selectedId) ?? null)
      : null;

  const visibleEnvelopes = selectedOutsideTop
    ? [...topEnvelopes, selectedOutsideTop]
    : topEnvelopes;

  return (
    <div role="group" aria-label="Danh mục chi tiêu" className="flex flex-wrap gap-2">
      {visibleEnvelopes.map((envelope) => {
        const isSelected = envelope.id === selectedId;
        return (
          <button
            key={envelope.id}
            type="button"
            disabled={disabled}
            aria-pressed={isSelected}
            onClick={() => onSelect(envelope.id)}
            className={cn(
              "inline-flex min-h-11 max-w-full touch-manipulation items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
              isSelected
                ? "border-primary bg-primary font-medium text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted/60",
            )}
          >
            <EnvelopeIcon name={envelope.icon} className="size-4 shrink-0" />
            <span className="truncate">{envelope.name}</span>
          </button>
        );
      })}
      <button
        type="button"
        disabled={disabled}
        onClick={onOpenAll}
        className="inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border border-dashed border-border bg-background px-3 py-2 text-sm font-medium text-muted-foreground transition-colors outline-none select-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
      >
        <LayoutGrid className="size-4 shrink-0" aria-hidden />
        <span>Tất cả</span>
      </button>
    </div>
  );
}
