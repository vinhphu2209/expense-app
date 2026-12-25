import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

export type CoverLinkProps = { count: number };

/** Leads to the cover screen; shows nothing when no envelope is below zero. */
export function CoverLink({ count }: CoverLinkProps): ReactElement | null {
  if (count === 0) return null;
  return (
    <Link
      href="/cover"
      className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm active:bg-destructive/20"
    >
      Có {count} khoản đang âm. Chọn cách bù
      <ChevronRight aria-hidden className="size-4 shrink-0" />
    </Link>
  );
}
