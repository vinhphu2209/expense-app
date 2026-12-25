"use client";

import { ArrowRight } from "lucide-react";
import { type ReactElement, useState } from "react";

import { Meter } from "@/components/shared/meter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  formatVnd,
  monthsToPay,
  percentOfTotal,
  type Repayment,
  subVnd,
} from "@/lib/domain";

export type RepaymentListProps = {
  repayments: Repayment[];
  nameById: ReadonlyMap<string, string>;
  onStop: (id: string) => Promise<ActionResult>;
};

/** Running monthly plans, with what is left. */
export function RepaymentList({
  repayments,
  nameById,
  onStop,
}: RepaymentListProps): ReactElement | null {
  const { isPending, run } = useAction();
  const [stopId, setStopId] = useState<string | null>(null);
  if (repayments.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">Đang trả dần</h2>
      <ul className="divide-y rounded-xl border">
        {repayments.map(({ id, payerId, fundId, total, monthly, paid }) => {
          const left = subVnd(total, paid);
          return (
            <li key={id} className="flex flex-col gap-2 p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-sm">
                    <span className="truncate">{nameById.get(payerId)}</span>
                    <ArrowRight aria-label="sang" className="size-4 shrink-0" />
                    <span className="truncate">{nameById.get(fundId)}</span>
                  </p>
                  <p className="font-semibold tabular-nums">{formatVnd(monthly)}/tháng</p>
                </div>
                <Button
                  variant="ghost"
                  className="h-11"
                  disabled={isPending}
                  onClick={() => {
                    setStopId(id);
                  }}
                >
                  Dừng
                </Button>
              </div>
              <Meter percent={percentOfTotal(paid, total)} isOver={false} label="Đã trích" />
              <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
                <span>
                  Đã trích {formatVnd(paid)} / {formatVnd(total)}
                </span>
                <span>Còn {monthsToPay(left, monthly)} tháng</span>
              </p>
            </li>
          );
        })}
      </ul>
      <AlertDialog
        open={stopId !== null}
        onOpenChange={(open) => {
          if (!open) setStopId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dừng trả dần?</AlertDialogTitle>
            <AlertDialogDescription>
              Phần đã trả đến tháng này được giữ nguyên. Các tháng sau sẽ không bị trừ nữa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="h-11"
              onClick={() => {
                const id = stopId;
                setStopId(null);
                if (id) run(() => onStop(id), "Đã dừng trả dần");
              }}
            >
              Dừng
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
