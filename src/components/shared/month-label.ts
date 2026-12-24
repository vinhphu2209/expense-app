import type { MonthKey } from "@/lib/domain";

/** @example monthLabel("2026-12-01") // "Tháng 12/2026" */
export function monthLabel(month: MonthKey): string {
  return `Tháng ${Number(month.slice(5, 7))}/${month.slice(0, 4)}`;
}
