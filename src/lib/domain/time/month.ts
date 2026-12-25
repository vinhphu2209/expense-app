import { z } from "zod";

/** First day of a calendar month in Asia/Ho_Chi_Minh, e.g. "2026-12-01" (ADR-0005). */
export type MonthKey = string & { readonly __brand: "MonthKey" };

// Vietnam has had a fixed UTC+7 offset without daylight saving since 1975.
const OFFSET_MS = 7 * 60 * 60 * 1000;

export const MonthKeySchema = z
  .string()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])-01$/)
  .transform((value) => value as MonthKey);

function toKey(year: number, monthIndex: number): MonthKey {
  return new Date(Date.UTC(year, monthIndex, 1)).toISOString().slice(0, 10) as MonthKey;
}

/** Calendar day in Vietnam, e.g. "2026-12-31". */
export function localDayOf(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Hour of the day in Vietnam, 0–23. */
export function localHourOf(instant: Date): number {
  return new Date(instant.getTime() + OFFSET_MS).getUTCHours();
}

/** @example monthKeyOf(new Date("2026-12-31T17:00:00Z")) // "2027-01-01" */
export function monthKeyOf(instant: Date): MonthKey {
  return `${localDayOf(instant).slice(0, 7)}-01` as MonthKey;
}

export function addMonths(month: MonthKey, count: number): MonthKey {
  return toKey(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + count);
}

/** The months a budget can be made for ahead of time or right now. */
export function isCurrentOrNextMonth(month: MonthKey, now: Date): boolean {
  const current = monthKeyOf(now);
  return month === current || month === addMonths(current, 1);
}

/** UTC bounds of the month: `from` is included, `to` is not. */
export function monthRange(month: MonthKey): { from: string; to: string } {
  const start = (key: MonthKey) =>
    new Date(new Date(`${key}T00:00:00Z`).getTime() - OFFSET_MS).toISOString();
  return { from: start(month), to: start(addMonths(month, 1)) };
}
