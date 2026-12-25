"use client";

import Link from "next/link";
import { type ReactElement, useState } from "react";

import { CoverLink } from "@/components/cover/cover-link";
import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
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
  type CloseMonthInput,
  type Envelope,
  formatVnd,
  type MonthCloseInput,
  type MonthKey,
  monthNet,
  negateVnd,
  type OverspendOption,
  planMonthClose,
  type SurplusOption,
} from "@/lib/domain";

import { ClosePreview } from "./close-preview";
import { OptionList } from "./option-list";
import { overspendOptions, surplusOptions } from "./options";

export type MonthCloseScreenProps = {
  month: MonthKey;
  /** The month is not over yet: closing is allowed, but the user should know. */
  isCurrentMonth: boolean;
  /** Envelopes and funds below zero; they can be covered one by one first. */
  shortCount: number;
  numbers: Pick<MonthCloseInput, "regular" | "funds" | "carriedIn">;
  envelopes: Envelope[];
  defaults: { surplus: SurplusOption; overspend: OverspendOption | null };
  onClose: (input: CloseMonthInput) => Promise<ActionResult>;
};

export function MonthCloseScreen({
  month,
  isCurrentMonth,
  shortCount,
  numbers,
  envelopes,
  defaults,
  onClose,
}: MonthCloseScreenProps): ReactElement {
  const { isPending, run } = useAction();
  const [surplus, setSurplus] = useState(defaults.surplus);
  const [isConfirming, setIsConfirming] = useState(false);
  const funds = envelopes.filter((envelope) => envelope.isFund && !envelope.isArchived);
  const [overspend, setOverspend] = useState(() => {
    const last = defaults.overspend;
    // The fund of the last close may be archived now; then the user chooses again.
    return last?.kind === "one_fund" && !funds.some((fund) => fund.id === last.fundId)
      ? null
      : last;
  });

  const net = monthNet(numbers.regular, numbers.carriedIn);
  const isOver = net < 0;
  const needsChoice = isOver && overspend === null;
  const plan = needsChoice
    ? null
    : planMonthClose({ ...numbers, surplus, overspend: overspend ?? { kind: "leave" } });

  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <BackHeader title={`Đóng ${monthLabel(month).toLowerCase()}`} href="/more" />
      <section aria-label="Kết quả tháng" className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">
          {isOver ? "Chi vượt ngân sách" : "Còn dư từ các khoản chi thường"}
        </p>
        <p className="text-2xl font-semibold tabular-nums">
          {formatVnd(isOver ? negateVnd(net) : net)}
        </p>
        {numbers.carriedIn > 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Đã trừ {formatVnd(numbers.carriedIn)} vượt chi từ tháng trước.
          </p>
        ) : null}
        {isCurrentMonth ? (
          <p className="mt-2 text-sm">
            Tháng này chưa hết. Sau khi đóng, bạn cần mở lại tháng nếu muốn nhập thêm khoản chi.
          </p>
        ) : null}
      </section>
      <CoverLink count={shortCount} />

      {isOver ? (
        <OptionList
          legend="Bù phần vượt chi bằng cách nào?"
          options={overspendOptions(funds, overspend)}
          value={overspend?.kind ?? null}
          onChange={setOverspend}
        />
      ) : net > 0 ? (
        <OptionList
          legend="Quỹ đã đủ mục tiêu thì sao?"
          options={surplusOptions}
          value={surplus}
          onChange={setSurplus}
        />
      ) : null}

      {overspend?.kind === "one_fund" && isOver ? (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Lấy từ quỹ
          <select
            className="h-12 rounded-lg border bg-background px-3 text-base"
            value={overspend.fundId}
            onChange={(event) => {
              setOverspend({ kind: "one_fund", fundId: event.target.value });
            }}
          >
            {funds.map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {plan ? (
        <ClosePreview plan={plan} envelopes={envelopes} />
      ) : (
        <p className="text-sm text-muted-foreground">Chọn một cách để xem trước số dư các quỹ.</p>
      )}

      <Button
        className="h-12 text-base"
        disabled={plan === null || isPending}
        onClick={() => {
          setIsConfirming(true);
        }}
      >
        {isPending ? "Đang đóng…" : "Đóng tháng"}
      </Button>
      <Link href={`/budget?month=${month}`} className="text-center text-sm underline">
        Xem lại ngân sách tháng này
      </Link>

      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Đóng {monthLabel(month).toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>
              Khoản chi và ngân sách của tháng sẽ được khóa. Bạn có thể mở lại tháng này trước khi
              đóng tháng sau.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="h-11"
              onClick={() => {
                setIsConfirming(false);
                if (!plan) return;
                run(
                  () =>
                    onClose({
                      month,
                      surplus,
                      overspend: isOver ? overspend : null,
                      expectedNet: plan.net,
                      expectedFunds: plan.funds.map(({ envelopeId, before, change }) => ({
                        envelopeId,
                        before,
                        change,
                      })),
                    }),
                  `Đã đóng ${monthLabel(month).toLowerCase()}`,
                );
              }}
            >
              Đóng tháng
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
