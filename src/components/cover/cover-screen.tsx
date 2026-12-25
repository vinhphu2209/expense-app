"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useState } from "react";

import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useAction } from "@/hooks/use-action";
import {
  type ActionResult,
  addMonths,
  type Cover,
  type CoverEnvelopeInput,
  type CoverSource,
  type Debt,
  type Envelope,
  formatVnd,
  isRunning,
  type MonthKey,
  monthsToRefill,
  openDebt,
  type Repayment,
  type ShortItem,
  type StartRepaymentInput,
  type UndoCoverInput,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import { CoverForm } from "./cover-form";
import { RepaymentForm } from "./repayment-form";
import { RepaymentList } from "./repayment-list";

export type CoverScreenProps = {
  month: MonthKey;
  items: ShortItem[];
  /** What each envelope gets next month. */
  contributions: ReadonlyMap<string, Vnd>;
  sources: CoverSource[];
  /** What the regular envelopes have left together; negative = overspent. */
  net: Vnd;
  /** What was already covered this month. */
  covers: Cover[];
  repayments: Repayment[];
  envelopes: Envelope[];
  onCover: (input: CoverEnvelopeInput) => Promise<ActionResult>;
  onUndo: (input: UndoCoverInput) => Promise<ActionResult>;
  onStartRepayment: (input: StartRepaymentInput) => Promise<ActionResult>;
  onStopRepayment: (id: string) => Promise<ActionResult>;
};

function ifLeftAlone({ envelope }: ShortItem, monthsToRefill: number | null): string {
  if (!envelope.isFund) {
    return "Nếu chưa bù: khi đóng tháng, các khoản chi thường còn dư sẽ bù trước, vẫn thiếu thì bạn chọn cách bù. Muốn trả dần thì bù từ một quỹ, rồi bấm Trả dần ở mục Đã bù.";
  }
  if (envelope.isArchived) return "Quỹ này đã lưu trữ nên không được góp thêm nữa.";
  return monthsToRefill === null
    ? "Nếu chưa bù: tiền vào quỹ hằng tháng không đủ bù, chỉ hết âm nhờ tiền dư khi đóng tháng."
    : `Nếu chưa bù: tiền vào quỹ hằng tháng sẽ bù hết sau khoảng ${monthsToRefill} tháng, nhanh hơn nếu cuối tháng còn dư.`;
}

export function CoverScreen({
  month,
  items,
  contributions,
  sources,
  net,
  covers,
  repayments,
  envelopes,
  onCover,
  onUndo,
  onStartRepayment,
  onStopRepayment,
}: CoverScreenProps): ReactElement {
  const { isPending, run } = useAction();
  // The id only: the numbers must follow the latest data while the drawer is open.
  const [itemId, setItemId] = useState<string | null>(null);
  const item = items.find(({ envelope }) => envelope.id === itemId) ?? null;
  const [debt, setDebt] = useState<Debt | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A new key per opening, so that typed amounts never carry over to another item.
  const [openCount, setOpenCount] = useState(0);
  const owedOf = (fundId: string, coveredId: string | null, owed: Vnd): Debt => ({
    fundId,
    coveredId,
    // Only an active fund can be paid back.
    owed: envelopes.some((e) => e.id === fundId && e.isFund && !e.isArchived)
      ? openDebt({ fundId, coveredId, owed }, repayments, month)
      : ZERO_VND,
  });
  // A plan pays, or later months have paid, a part of what a fund is short.
  const openShort = ({ envelope, short }: ShortItem) =>
    openDebt({ fundId: envelope.id, coveredId: null, owed: short }, repayments, month);
  const planNote = (short: ShortItem): string | null => {
    if (
      repayments.some(
        (p) =>
          isRunning(p) &&
          p.fundId === short.envelope.id &&
          p.coveredId === null &&
          p.closedMonth === null,
      )
    ) {
      return "Đang trả dần. Muốn bù ngay thì dừng kế hoạch ở dưới trước.";
    }
    const isPaid = openShort(short) < short.short;
    if (!isPaid) return null;
    return openShort(short) === 0
      ? "Các tháng sau đã trả đủ khoản này."
      : `Các tháng sau đã trả một phần, còn ${formatVnd(openShort(short))} cần bù.`;
  };
  const refillTime = ({ envelope, short }: ShortItem) =>
    monthsToRefill(
      { fundId: envelope.id, coveredId: null, owed: short },
      contributions.get(envelope.id) ?? ZERO_VND,
      repayments,
    );

  function open(next: { itemId: string } | { debt: Debt }): void {
    setItemId("itemId" in next ? next.itemId : null);
    setDebt("debt" in next ? next.debt : null);
    setOpenCount((count) => count + 1);
    setIsOpen(true);
  }
  const close = () => {
    setIsOpen(false);
  };
  const nameById = new Map(envelopes.map((envelope) => [envelope.id, envelope.name]));

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <BackHeader title="Bù khoản âm" href="/more" />
      <p className="text-sm text-muted-foreground">
        {monthLabel(month)}. Bù là chuyển ngân sách giữa các danh mục và quỹ, tiền trong tài khoản
        không đổi.
      </p>

      {items.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm">
          {monthLabel(month)} không có khoản nào đang âm.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((short) => (
            <li key={short.envelope.id} className="flex flex-col gap-3 rounded-xl border p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="min-w-0 truncate font-medium">{short.envelope.name}</h2>
                <p className="shrink-0 font-semibold text-destructive tabular-nums">
                  −{formatVnd(short.short)}
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                {ifLeftAlone(short, refillTime(short))}
              </p>
              {planNote(short) ? <p className="text-sm">{planNote(short)}</p> : null}
              {openShort(short) > 0 ? (
                <Button
                  variant="outline"
                  className="h-11 text-base"
                  disabled={sources.length === 0}
                  onClick={() => {
                    open({ itemId: short.envelope.id });
                  }}
                >
                  Chọn nguồn bù
                </Button>
              ) : null}
              {owedOf(short.envelope.id, null, short.short).owed > 0 ? (
                <Button
                  variant="outline"
                  className="h-11 text-base"
                  onClick={() => {
                    open({ debt: owedOf(short.envelope.id, null, short.short) });
                  }}
                >
                  Trả dần mỗi tháng
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {sources.length === 0 && items.some((short) => openShort(short) > 0) ? (
        <p className="text-sm text-muted-foreground">
          Hiện không có danh mục hay quỹ nào còn tiền để bù.
        </p>
      ) : null}

      {covers.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Đã bù trong tháng</h2>
          <ul className="divide-y rounded-xl border">
            {covers.map(({ fromId, toId, amount }) => (
              <li key={`${fromId} ${toId}`} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-sm">
                    <span className="truncate">{nameById.get(fromId)}</span>
                    <ArrowRight aria-label="sang" className="size-4 shrink-0" />
                    <span className="truncate">{nameById.get(toId)}</span>
                  </p>
                  <p className="font-semibold tabular-nums">{formatVnd(amount)}</p>
                </div>
                {owedOf(fromId, toId, amount).owed > 0 ? (
                  <Button
                    variant="ghost"
                    className="h-11 px-2"
                    onClick={() => {
                      open({ debt: owedOf(fromId, toId, amount) });
                    }}
                  >
                    Trả dần
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  className="h-11 px-2"
                  disabled={isPending}
                  onClick={() => {
                    run(() => onUndo({ month, fromId, toId, amount }), "Đã hoàn tác");
                  }}
                >
                  Hoàn tác
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <RepaymentList
        repayments={repayments.filter(isRunning)}
        nameById={nameById}
        onStop={onStopRepayment}
      />

      <Link href="/month-close" className="text-center text-sm underline">
        Đến phần đóng tháng
      </Link>

      <Drawer open={isOpen && (item !== null || debt !== null)} onOpenChange={setIsOpen}>
        <DrawerContent>
          {item ? (
            <>
              <DrawerHeader>
                <DrawerTitle>Bù cho {item.envelope.name}</DrawerTitle>
                <DrawerDescription>
                  Cần bù {formatVnd(openShort(item))}. Lấy từ một hoặc nhiều nguồn, bù một phần cũng
                  được.
                </DrawerDescription>
              </DrawerHeader>
              <CoverForm
                key={openCount}
                month={month}
                item={item}
                owed={openShort(item)}
                sources={sources}
                net={net}
                onCover={onCover}
                onDone={close}
              />
            </>
          ) : debt ? (
            <>
              <DrawerHeader>
                <DrawerTitle>Trả dần cho {nameById.get(debt.fundId)}</DrawerTitle>
                <DrawerDescription>
                  Từ {monthLabel(addMonths(month, 1)).toLowerCase()}, mỗi tháng app tự trích một
                  phần ngân sách để trả lại quỹ, đến khi đủ tổng cần trả.
                </DrawerDescription>
              </DrawerHeader>
              <RepaymentForm
                key={openCount}
                month={month}
                debt={debt}
                envelopes={envelopes}
                contributions={contributions}
                repayments={repayments}
                onStart={onStartRepayment}
                onDone={close}
              />
            </>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
