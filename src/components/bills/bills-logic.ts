import type { Account, Bill, DueBill, MonthKey } from "@/lib/domain";

/** @example dayLabel("2026-12-05") // "05/12" */
export function dayLabel(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export function statusLabel(item: DueBill): string {
  const day = dayLabel(item.dueDay);
  if (item.status === "paid") return "Đã trả";
  if (item.status === "overdue") return `Quá hạn từ ${day}`;
  return item.status === "soon" ? `Sắp đến hạn ${day}` : `Hạn ${day}`;
}

/** Value of `<input type="month">` ("2026-12") to a month; null when empty or not valid. */
export function monthFromInput(value: string): MonthKey | null {
  return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value) ? (`${value}-01` as MonthKey) : null;
}

/** A bill can be paid from any account; a debt only from an account that holds money. */
export function payingAccounts(
  accounts: readonly Account[],
  toAccountId: string | null,
): Account[] {
  return accounts.filter((account) => toAccountId === null || account.type === "asset");
}

/** The usual account when it can still be used, otherwise the first one that can. */
export function payingAccountId(
  accounts: readonly Account[],
  bill: Pick<Bill, "accountId" | "toAccountId"> | null,
): string | null {
  const usable = payingAccounts(accounts, bill?.toAccountId ?? null);
  return (usable.find((account) => account.id === bill?.accountId) ?? usable[0])?.id ?? null;
}
