import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { UnsentWarning } from "@/components/offline/unsent-warning";
import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
import { StartOverScreen } from "@/components/start-over/start-over-screen";
import { buttonVariants } from "@/components/ui/button";
import { negateVnd, resetFundChange, ZERO_VND } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { startOver } from "@/server/actions/start-over";
import { getStartOver } from "@/server/queries/start-over";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Bắt đầu lại" };

export default async function StartOverPage(): Promise<ReactElement> {
  const { supabase, userId } = await requireSession();
  const { month, openMonth, pending, accounts, funds, used } = await getStartOver(
    supabase,
    new Date(),
  );
  const blocker =
    openMonth !== null
      ? {
          text: `Bạn cần đóng ${monthLabel(openMonth).toLowerCase()} trước. Chọn cách nào cũng được, vì số dư các quỹ sẽ được nhập lại ở bước này.`,
          href: "/month-close",
          label: `Đóng ${monthLabel(openMonth).toLowerCase()}`,
        }
      : pending > 0
        ? {
            text: `Còn ${pending} khoản chi chưa chọn danh mục. Chọn xong rồi hãy bắt đầu lại, để số tiền chia ngân sách được đúng.`,
            href: "/transactions",
            label: "Xem giao dịch",
          }
        : null;
  return (
    <>
      <div className="px-4 pt-4 empty:hidden">
        <UnsentWarning
          userId={userId}
          advice="Các khoản này chưa được tính, gửi xong rồi hãy bắt đầu lại."
        />
      </div>
      {blocker ? (
        <div className="flex flex-col gap-4 px-4 py-4">
          <BackHeader title="Bắt đầu lại" href="/more" />
          <p className="text-sm text-muted-foreground">{blocker.text}</p>
          <Link href={blocker.href} className={cn(buttonVariants(), "h-12 text-base")}>
            {blocker.label}
          </Link>
        </div>
      ) : (
        <StartOverScreen
          key={month}
          month={month}
          accounts={accounts}
          funds={funds.map(({ envelope, line }) => ({
            envelope,
            saved: negateVnd(resetFundChange(line, ZERO_VND)),
          }))}
          used={used}
          onStart={startOver}
        />
      )}
    </>
  );
}
