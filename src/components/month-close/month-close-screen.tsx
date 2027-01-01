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
  isReadyToClose,
  type MonthCloseInput,
  type MonthKey,
  monthNet,
  negateVnd,
  type OverspendPart,
  type OverspendPreset,
  planMonthClose,
  presetParts,
  type ShortfallOption,
  type SurplusOption,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { ClosePreview } from "./close-preview";
import { OptionList } from "./option-list";
import {
  overspendOptions,
  type SelectedOverspend,
  shortfallOptions,
  surplusOptions,
} from "./options";
import { OverspendForm } from "./overspend-form";
import { areRowsValid, partOf, type PartRow, rowOf } from "./overspend-rows";

export type MonthCloseScreenProps = {
  month: MonthKey;
  /** The month is not over yet: closing is allowed, but the user should know. */
  isCurrentMonth: boolean;
  /** Envelopes and funds below zero; they can be covered one by one first. */
  shortCount: number;
  numbers: Pick<MonthCloseInput, "regular" | "funds" | "carriedIn">;
  envelopes: Envelope[];
  /** Planned fund contributions, which this close makes final. */
  planned: ReadonlyMap<string, Vnd>;
  /** What every envelope has to spend next month. */
  budgets: ReadonlyMap<string, Vnd>;
  defaults: {
    surplus: SurplusOption;
    shortfall: ShortfallOption;
    overspend: OverspendPreset | null;
  };
  onClose: (input: CloseMonthInput) => Promise<ActionResult>;
};

export function MonthCloseScreen({
  month,
  isCurrentMonth,
  shortCount,
  numbers,
  envelopes,
  planned,
  budgets,
  defaults,
  onClose,
}: MonthCloseScreenProps): ReactElement {
  const { isPending, run } = useAction();
  const [surplus, setSurplus] = useState(defaults.surplus);
  const [shortfall, setShortfall] = useState(defaults.shortfall);
  const [isConfirming, setIsConfirming] = useState(false);
  const funds = envelopes.filter((envelope) => envelope.isFund && !envelope.isArchived);
  const [rows, setRows] = useState<PartRow[]>([]);
  const [choice, setChoice] = useState<SelectedOverspend | null>(() => {
    const last = defaults.overspend;
    // The fund of the last close may be archived now; then the user chooses again.
    return last?.kind === "one_fund" && !funds.some((fund) => fund.id === last.fundId)
      ? null
      : last;
  });

  const net = monthNet(numbers.regular, numbers.carriedIn);
  const isOver = net < 0;
  const isCombined = isOver && choice?.kind === "combined";
  const canRefill = net > 0 && numbers.funds.some((fund) => fund.shortfall > 0);
  // Below zero by more than what can be refilled: a repayment plan takes care of the difference.
  const repaidFunds = numbers.funds
    .filter((fund) => fund.balance < 0 && fund.shortfall < negateVnd(fund.balance))
    .flatMap((fund) => envelopes.find(({ id }) => id === fund.envelopeId)?.name ?? []);
  const missing = isOver ? negateVnd(net) : ZERO_VND;
  const limits = {
    balances: new Map(numbers.funds.map((fund) => [fund.envelopeId, fund.balance])),
    budgets,
  };
  const partsOf = (from: SelectedOverspend | null): OverspendPart[] => {
    if (from === null) return [];
    return from.kind === "combined"
      ? rows.flatMap((row) => partOf(row) ?? [])
      : presetParts(from, missing, numbers.funds);
  };
  const overspend = partsOf(choice);
  const plan =
    isOver && choice === null
      ? null
      : planMonthClose({ ...numbers, surplus, shortfall, overspend });
  const canClose =
    plan !== null && isReadyToClose(plan) && (!isCombined || areRowsValid(rows, limits));

  function choose(next: SelectedOverspend): void {
    // Start from what was chosen before, so that a fund with too little only needs one more way.
    if (next.kind === "combined" && rows.length === 0) {
      setRows(overspend.map((part) => rowOf(part, crypto.randomUUID())));
    }
    setChoice(next);
  }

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

      {canRefill ? (
        <div className="flex flex-col gap-2">
          <OptionList
            legend="Quỹ đang âm thì sao?"
            options={shortfallOptions}
            value={shortfall}
            onChange={setShortfall}
          />
          {shortfall === "refill_first" && repaidFunds.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Phần âm đang được trả góp thì không bù thêm: {repaidFunds.join(", ")}.
            </p>
          ) : null}
        </div>
      ) : null}
      {isOver ? (
        <OptionList
          legend="Bù phần vượt chi bằng cách nào?"
          options={overspendOptions(funds, choice)}
          value={choice?.kind ?? null}
          onChange={choose}
        />
      ) : net > 0 ? (
        <OptionList
          legend="Quỹ đã đủ mục tiêu thì sao?"
          options={surplusOptions}
          value={surplus}
          onChange={setSurplus}
        />
      ) : null}

      {choice?.kind === "one_fund" && isOver ? (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Lấy từ quỹ
          <select
            className="h-12 rounded-lg border bg-background px-3 text-base"
            value={choice.fundId}
            onChange={(event) => {
              setChoice({ kind: "one_fund", fundId: event.target.value });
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

      {isCombined ? (
        <OverspendForm
          month={month}
          missing={missing}
          rows={rows}
          envelopes={envelopes}
          limits={limits}
          onChange={setRows}
        />
      ) : null}

      {plan ? (
        <ClosePreview
          month={month}
          plan={plan}
          envelopes={envelopes}
          budgets={budgets}
          planned={planned}
          isCombined={isCombined}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Chọn một cách để xem trước số dư các quỹ.</p>
      )}

      <Button
        className="h-12 text-base"
        disabled={!canClose || isPending}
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
                      shortfall,
                      overspend: isOver ? overspend : [],
                      choice: isOver ? (choice?.kind ?? null) : null,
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
