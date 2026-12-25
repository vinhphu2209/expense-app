import { type MonthKey, monthKeyOf, MonthKeySchema } from "@/lib/domain";

import "server-only";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `?month=2026-12-01`, or the current month in Vietnam when it is missing or invalid. */
export async function monthParam(searchParams: SearchParams): Promise<MonthKey> {
  const parsed = MonthKeySchema.safeParse((await searchParams).month);
  return parsed.success ? parsed.data : monthKeyOf(new Date());
}
