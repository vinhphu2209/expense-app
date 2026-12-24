import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { addMonths, type MonthKey } from "@/lib/domain";

import { monthLabel } from "./month-label";

export type MonthNavProps = { month: MonthKey; path: string };

const linkClass = "flex size-11 items-center justify-center rounded-lg active:bg-muted";

/** Month title with links to the previous and next month. */
export function MonthNav({ month, path }: MonthNavProps): ReactElement {
  return (
    <div className="flex items-center justify-between">
      <Link
        href={`${path}?month=${addMonths(month, -1)}`}
        aria-label="Tháng trước"
        className={linkClass}
      >
        <ChevronLeft aria-hidden className="size-5" />
      </Link>
      <h1 className="text-lg font-semibold">{monthLabel(month)}</h1>
      <Link
        href={`${path}?month=${addMonths(month, 1)}`}
        aria-label="Tháng sau"
        className={linkClass}
      >
        <ChevronRight aria-hidden className="size-5" />
      </Link>
    </div>
  );
}
