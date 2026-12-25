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
  type Cover,
  type CoverEnvelopeInput,
  type CoverSource,
  type Envelope,
  formatVnd,
  type MonthKey,
  type ShortItem,
  type UndoCoverInput,
  type Vnd,
} from "@/lib/domain";

import { CoverForm } from "./cover-form";

/** Null when next month brings the fund nothing. */
type Item = ShortItem & { monthsToRefill: number | null };

export type CoverScreenProps = {
  month: MonthKey;
  items: Item[];
  sources: CoverSource[];
  /** What the regular envelopes have left together; negative = overspent. */
  net: Vnd;
  /** What was already covered this month. */
  covers: Cover[];
  envelopes: Envelope[];
  onCover: (input: CoverEnvelopeInput) => Promise<ActionResult>;
  onUndo: (input: UndoCoverInput) => Promise<ActionResult>;
};

function ifLeftAlone({ envelope, monthsToRefill }: Item): string {
  if (!envelope.isFund) {
    return "Nếu để nguyên: khi đóng tháng, phần này được bù bằng các khoản chi thường còn dư trước.";
  }
  if (envelope.isArchived) return "Quỹ này đã lưu trữ nên không được góp thêm nữa.";
  return monthsToRefill === null
    ? "Nếu để nguyên: tháng sau quỹ này không được góp, nên chỉ hết âm nhờ tiền dư khi đóng tháng."
    : `Nếu để nguyên: phần góp hằng tháng sẽ bù hết sau khoảng ${monthsToRefill} tháng, nhanh hơn nếu cuối tháng còn dư.`;
}

export function CoverScreen({
  month,
  items,
  sources,
  net,
  covers,
  envelopes,
  onCover,
  onUndo,
}: CoverScreenProps): ReactElement {
  const { isPending, run } = useAction();
  // The id only: the numbers must follow the latest data while the drawer is open.
  const [itemId, setItemId] = useState<string | null>(null);
  const item = items.find(({ envelope }) => envelope.id === itemId) ?? null;
  const [isOpen, setIsOpen] = useState(false);
  // A new key per opening, so that typed amounts never carry over to another item.
  const [openCount, setOpenCount] = useState(0);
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
              <p className="text-sm text-muted-foreground">{ifLeftAlone(short)}</p>
              <Button
                variant="outline"
                className="h-11 text-base"
                disabled={sources.length === 0}
                onClick={() => {
                  setItemId(short.envelope.id);
                  setOpenCount((count) => count + 1);
                  setIsOpen(true);
                }}
              >
                Chọn nguồn bù
              </Button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && sources.length === 0 ? (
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
                <Button
                  variant="ghost"
                  className="h-11"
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

      <Link href="/month-close" className="text-center text-sm underline">
        Đến phần đóng tháng
      </Link>

      <Drawer open={isOpen && item !== null} onOpenChange={setIsOpen}>
        <DrawerContent>
          {item ? (
            <>
              <DrawerHeader>
                <DrawerTitle>Bù cho {item.envelope.name}</DrawerTitle>
                <DrawerDescription>
                  Thiếu {formatVnd(item.short)}. Lấy từ một hoặc nhiều nguồn, bù một phần cũng được.
                </DrawerDescription>
              </DrawerHeader>
              <CoverForm
                key={openCount}
                month={month}
                item={item}
                sources={sources}
                net={net}
                onCover={onCover}
                onDone={() => {
                  setIsOpen(false);
                }}
              />
            </>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
