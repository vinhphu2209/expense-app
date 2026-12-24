"use client";

import { CircleCheck, Pencil, Plus } from "lucide-react";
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
import { useRefreshOnNewDay } from "@/hooks/use-refresh-on-new-day";
import {
  type Account,
  type ActionResult,
  type Bill,
  type BillPayment,
  type DueBill,
  type Envelope,
  formatVnd,
  listDueBills,
  type MonthKey,
  type PayBillInput,
  type SaveBillInput,
  sumUnpaid,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import { BillForm } from "./bill-form";
import { statusLabel } from "./bills-logic";
import { PayBillForm } from "./pay-bill-form";

export type BillsScreenProps = {
  /** Calendar day in Vietnam. */
  today: string;
  bills: Bill[];
  payments: BillPayment[];
  accounts: Account[];
  envelopes: Envelope[];
  onSave: (input: SaveBillInput) => Promise<ActionResult>;
  onStop: (id: string) => Promise<ActionResult>;
  onPay: (input: PayBillInput) => Promise<ActionResult>;
  onUndo: (transactionId: string) => Promise<ActionResult>;
};

type Panel = { kind: "pay"; item: DueBill } | { kind: "edit"; bill: Bill | null };

export function BillsScreen({
  today,
  bills,
  payments,
  accounts,
  envelopes,
  onSave,
  onStop,
  onPay,
  onUndo,
}: BillsScreenProps): ReactElement {
  useRefreshOnNewDay(today);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A new key per opening, so that a form never keeps what was typed for another bill.
  const [openCount, setOpenCount] = useState(0);
  const { isPending, run } = useAction();

  const currentMonth = `${today.slice(0, 7)}-01` as MonthKey;
  const due = listDueBills(bills, payments, today);
  const unpaid = due.filter((item) => item.payment === null);
  const paid = due.filter((item) => item.payment !== null);
  const listed = new Set(due.map((item) => item.bill.id));
  const others = bills.filter((bill) => !listed.has(bill.id));
  const { total, unknownCount } = sumUnpaid(due);
  const nameById = new Map([
    ...accounts.map((account) => [account.id, account.name] as const),
    ...envelopes.map((envelope) => [envelope.id, envelope.name] as const),
  ]);
  const targetOf = (bill: Bill) =>
    bill.toAccountId === null
      ? (nameById.get(bill.envelopeId ?? "") ?? "")
      : `Trả nợ ${nameById.get(bill.toAccountId) ?? ""}`;

  function open(next: Panel): void {
    setPanel(next);
    setOpenCount((count) => count + 1);
    setIsOpen(true);
  }
  const close = () => {
    setIsOpen(false);
  };

  const renderItem = (item: DueBill) => (
    <li key={`${item.bill.id} ${item.month}`}>
      <button
        type="button"
        className="flex min-h-16 w-full items-center justify-between gap-3 p-3 text-left active:bg-muted"
        onClick={() => {
          open({ kind: "pay", item });
        }}
      >
        <span className="min-w-0">
          <span className="block truncate font-medium">{item.bill.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {targetOf(item.bill)}
          </span>
          <span
            className={cn(
              "block text-xs text-muted-foreground",
              item.status === "overdue" && "font-medium text-destructive",
              item.status === "soon" && "font-medium text-foreground",
            )}
          >
            {statusLabel(item)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 font-semibold tabular-nums">
          {item.payment ? (
            <>
              {formatVnd(item.payment.amount)}
              <CircleCheck aria-hidden className="size-5 text-muted-foreground" />
            </>
          ) : item.bill.expectedAmount === null ? (
            <span className="text-sm font-normal text-muted-foreground">Chưa rõ số tiền</span>
          ) : (
            formatVnd(item.bill.expectedAmount)
          )}
        </span>
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <BackHeader title="Hóa đơn và nợ" href="/more" />
      {bills.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Thêm các khoản phải trả hằng tháng như internet, tiền nhà hay kỳ trả góp. Đến hạn, bạn chỉ
          cần bấm “Đã trả” là app ghi giao dịch.
        </p>
      ) : (
        <div className="rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">Còn phải trả</p>
          <p className="text-2xl font-semibold tabular-nums">{formatVnd(total)}</p>
          {unknownCount > 0 ? (
            <p className="text-sm text-muted-foreground">
              Chưa gồm {unknownCount} khoản chưa rõ số tiền
            </p>
          ) : null}
        </div>
      )}

      {unpaid.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Cần trả</h2>
          <ul className="divide-y rounded-xl border">{unpaid.map(renderItem)}</ul>
        </section>
      ) : null}
      {paid.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Đã trả</h2>
          <ul className="divide-y rounded-xl border">{paid.map(renderItem)}</ul>
        </section>
      ) : null}
      {others.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Không có kỳ nào cần trả</h2>
          <ul className="divide-y rounded-xl border">
            {others.map((bill) => (
              <li key={bill.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-left active:bg-muted"
                  onClick={() => {
                    open({ kind: "edit", bill });
                  }}
                >
                  <span className="min-w-0 truncate font-medium">{bill.name}</span>
                  <Pencil aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Button
        variant="outline"
        className="h-12 text-base"
        onClick={() => {
          open({ kind: "edit", bill: null });
        }}
      >
        <Plus aria-hidden />
        Thêm khoản phải trả
      </Button>

      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          {panel?.kind === "pay" ? (
            <>
              <DrawerHeader>
                <DrawerTitle>{panel.item.bill.name}</DrawerTitle>
                <DrawerDescription>
                  {monthLabel(panel.item.month)} · {statusLabel(panel.item)}
                </DrawerDescription>
              </DrawerHeader>
              <div key={openCount} className="flex flex-col gap-3 p-4 pb-8">
                {panel.item.payment ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Đã ghi {formatVnd(panel.item.payment.amount)}. Hoàn tác sẽ xóa giao dịch này
                      và hóa đơn trở lại chưa trả.
                    </p>
                    <Button
                      variant="outline"
                      className="h-12 text-base"
                      disabled={isPending}
                      onClick={() => {
                        const { payment } = panel.item;
                        if (payment) {
                          run(() => onUndo(payment.transactionId), "Đã hoàn tác", close);
                        }
                      }}
                    >
                      Hoàn tác
                    </Button>
                  </>
                ) : (
                  <PayBillForm item={panel.item} accounts={accounts} onPay={onPay} onDone={close} />
                )}
                <Button
                  variant="ghost"
                  className="h-12 text-base"
                  disabled={isPending}
                  onClick={() => {
                    open({ kind: "edit", bill: panel.item.bill });
                  }}
                >
                  Sửa thông tin
                </Button>
              </div>
            </>
          ) : panel?.kind === "edit" ? (
            <>
              <DrawerHeader>
                <DrawerTitle>
                  {panel.bill ? "Sửa khoản phải trả" : "Khoản phải trả mới"}
                </DrawerTitle>
                <DrawerDescription>Lặp lại mỗi tháng vào ngày đến hạn.</DrawerDescription>
              </DrawerHeader>
              <BillForm
                key={openCount}
                bill={panel.bill}
                currentMonth={currentMonth}
                accounts={accounts}
                envelopes={envelopes}
                onSave={onSave}
                onStop={onStop}
                onDone={close}
              />
            </>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
