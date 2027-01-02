import {
  ArrowLeftRight,
  CalendarCheck,
  ChartColumn,
  ChevronRight,
  type LucideIcon,
  ReceiptText,
  RotateCcw,
  Settings,
  Settings2,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { type ReactElement, Suspense } from "react";

import { UnsentWarning } from "@/components/offline/unsent-warning";
import { Button } from "@/components/ui/button";
import { signOut } from "@/server/actions/auth";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Thêm" };

const LINKS: { href: string; label: string; description: string; icon: LucideIcon }[] = [
  {
    href: "/summary",
    label: "Tổng kết tháng",
    description: "Tiền đi đâu, để dành được bao nhiêu, gửi thành ảnh",
    icon: ChartColumn,
  },
  {
    href: "/bills",
    label: "Hóa đơn và nợ",
    description: "Khoản phải trả hằng tháng",
    icon: ReceiptText,
  },
  {
    href: "/cover",
    label: "Bù khoản âm",
    description: "Chọn nguồn bù cho từng khoản vượt chi",
    icon: ArrowLeftRight,
  },
  {
    href: "/month-close",
    label: "Đóng tháng",
    description: "Chia tiền dư hoặc bù phần vượt chi",
    icon: CalendarCheck,
  },
  { href: "/accounts", label: "Tài khoản", description: "Số dư và nợ", icon: Wallet },
  {
    href: "/funds/settings",
    label: "Cài đặt quỹ",
    description: "Mục tiêu và tỷ lệ nhận tiền dư",
    icon: Settings2,
  },
  {
    href: "/start-over",
    label: "Bắt đầu lại",
    description: "Nhập tiền đang có, đang nợ rồi chia lại tháng này",
    icon: RotateCcw,
  },
  {
    href: "/settings",
    label: "Cài đặt",
    description: "Mẫu nhập nhanh, mức cảnh báo",
    icon: Settings,
  },
];

export default function MorePage(): ReactElement {
  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <h1 className="text-xl font-semibold">Thêm</h1>
      <ul className="divide-y rounded-xl border">
        {LINKS.map(({ href, label, description, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 p-3 active:bg-muted">
              <Icon aria-hidden className="size-5" />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="text-sm text-muted-foreground">{description}</span>
              </span>
              <ChevronRight aria-hidden className="ml-auto size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      <Suspense fallback={null}>
        <SignOutWarning />
      </Suspense>
      <form action={signOut}>
        <Button type="submit" variant="outline" className="h-12 w-full text-base">
          Đăng xuất
        </Button>
      </form>
    </div>
  );
}

async function SignOutWarning(): Promise<ReactElement> {
  const { userId } = await requireSession();
  return (
    <UnsentWarning
      userId={userId}
      advice="Nếu đăng xuất, chúng nằm lại trên máy tới khi bạn đăng nhập lại."
    />
  );
}
