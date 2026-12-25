"use client";

import {
  ChartPie,
  CirclePlus,
  Ellipsis,
  ListOrdered,
  type LucideIcon,
  PiggyBank,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

const ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Nhập", icon: CirclePlus },
  { href: "/transactions", label: "Giao dịch", icon: ListOrdered },
  { href: "/budget", label: "Ngân sách", icon: ChartPie },
  { href: "/funds", label: "Quỹ", icon: PiggyBank },
  { href: "/more", label: "Thêm", icon: Ellipsis },
];

export function BottomNav(): ReactElement {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background px-safe pb-safe"
    >
      <ul className="mx-auto flex h-16 max-w-md">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-xs",
                  isActive ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden className="size-6" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
