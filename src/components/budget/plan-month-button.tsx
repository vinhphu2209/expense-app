"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/domain";

export type PlanMonthButtonProps = { onPlan: () => Promise<ActionResult> };

/** Makes the budget of next month ahead of time; the page then shows it, ready to edit. */
export function PlanMonthButton({ onPlan }: PlanMonthButtonProps): ReactElement {
  const { isPending, run } = useAction();
  return (
    <div className="flex flex-col gap-2">
      <Button
        className="h-12 text-base"
        disabled={isPending}
        onClick={() => {
          run(onPlan, "Đã tạo ngân sách tháng sau");
        }}
      >
        {isPending ? "Đang tạo…" : "Lập ngân sách trước"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Chép thu nhập và phần trăm từ tháng này, rồi bạn sửa lại.
      </p>
    </div>
  );
}
