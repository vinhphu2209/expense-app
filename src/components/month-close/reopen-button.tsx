"use client";

import type { ReactElement } from "react";

import { monthLabel } from "@/components/shared/month-label";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ActionResult, MonthKey } from "@/lib/domain";

export type ReopenButtonProps = {
  month: MonthKey;
  onReopen: (month: MonthKey) => Promise<ActionResult>;
};

export function ReopenButton({ month, onReopen }: ReopenButtonProps): ReactElement {
  const { isPending, run } = useAction();
  const label = monthLabel(month).toLowerCase();
  return (
    <Button
      variant="outline"
      className="h-12 text-base"
      disabled={isPending}
      onClick={() => {
        run(() => onReopen(month), `Đã mở lại ${label}`);
      }}
    >
      {isPending ? "Đang mở lại…" : `Mở lại ${label}`}
    </Button>
  );
}
