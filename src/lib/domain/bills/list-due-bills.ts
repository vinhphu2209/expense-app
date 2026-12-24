import { sumVnd, type Vnd, ZERO_VND } from "../money";
import { addMonths, type MonthKey } from "../time";
import type { Bill, BillPayment } from "./schema";

/** Unpaid bills older than this are no longer listed. */
export const BILL_LOOKBACK_MONTHS = 12;

/** Bills due early next month are listed this many days ahead, so they can be paid early. */
const LOOKAHEAD_DAYS = 7;

const SOON_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DueBill = {
  bill: Bill;
  month: MonthKey;
  /** Calendar day, e.g. "2026-02-28". */
  dueDay: string;
  status: "overdue" | "soon" | "upcoming" | "paid";
  payment: BillPayment | null;
};

/** @example dueDayOf("2026-02-01", 31) // "2026-02-28" */
export function dueDayOf(month: MonthKey, day: number): string {
  const lastDay = new Date(Date.parse(addMonths(month, 1)) - DAY_MS).getUTCDate();
  return `${month.slice(0, 8)}${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

/**
 * What there is to pay on a calendar day in Vietnam: every bill of this month, the bills of next
 * month that are due within a week, and the bills of earlier months that were never paid. Sorted by
 * due day.
 */
export function listDueBills(
  bills: readonly Bill[],
  payments: readonly BillPayment[],
  today: string,
): DueBill[] {
  const current = `${today.slice(0, 7)}-01` as MonthKey;
  const paymentByKey = new Map(
    payments.map((payment) => [`${payment.billId} ${payment.month}`, payment]),
  );
  const due: DueBill[] = [];
  for (let back = BILL_LOOKBACK_MONTHS; back >= -1; back -= 1) {
    const month = addMonths(current, -back);
    for (const bill of bills) {
      if (month < bill.firstMonth || (bill.lastMonth !== null && month > bill.lastMonth)) continue;
      const payment = paymentByKey.get(`${bill.id} ${month}`) ?? null;
      if (payment !== null && month < current) continue;
      const dueDay = dueDayOf(month, bill.dueDay);
      if (month > current && daysBetween(today, dueDay) > LOOKAHEAD_DAYS) continue;
      due.push({ bill, month, dueDay, payment, status: statusOf(dueDay, today, payment !== null) });
    }
  }
  return due.toSorted(
    (a, b) => a.dueDay.localeCompare(b.dueDay) || a.bill.name.localeCompare(b.bill.name),
  );
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

function statusOf(dueDay: string, today: string, isPaid: boolean): DueBill["status"] {
  if (isPaid) return "paid";
  if (dueDay < today) return "overdue";
  return daysBetween(today, dueDay) <= SOON_DAYS ? "soon" : "upcoming";
}

/** What is left to pay. Bills without a usual amount are counted, not added up. */
export function sumUnpaid(due: readonly DueBill[]): { total: Vnd; unknownCount: number } {
  const unpaid = due.filter((item) => item.payment === null);
  return {
    total: sumVnd(unpaid.map((item) => item.bill.expectedAmount ?? ZERO_VND)),
    unknownCount: unpaid.filter((item) => item.bill.expectedAmount === null).length,
  };
}
