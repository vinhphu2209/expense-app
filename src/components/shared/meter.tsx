import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export type MeterProps = { percent: number | null; isOver?: boolean; label: string };

/** Thin progress bar. The numbers next to it carry the same information as text. */
export function Meter({ percent, isOver = false, label }: MeterProps): ReactElement {
  const width = Math.min(100, Math.max(0, percent ?? 0));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={width}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn("h-full rounded-full", isOver ? "bg-destructive" : "bg-emerald-600")}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
