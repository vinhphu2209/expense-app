import {
  formatVnd,
  type FundResult,
  type LargeExpense,
  localDayOf,
  type MonthSummary,
  negateVnd,
  subVnd,
  sumVnd,
  type Vnd,
} from "@/lib/domain";

/** Texts that the screen and the shared image have in common. */

/** `running`: the current month. `open`: over, but not closed. `closed`: nothing changes any more. */
export type MonthStatus = "running" | "open" | "closed";

export type Verdict = { isGood: boolean; text: string };

/** @example "2026-12-28" → "28/12" */
export function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export function signedVnd(amount: Vnd): string {
  return `${amount > 0 ? "+" : ""}${formatVnd(amount)}`;
}

/** In a running month nothing is kept yet: it is what is left so far. */
export function keptLabel(status: MonthStatus): string {
  return status === "running" ? "Còn lại đến nay" : "Để dành được";
}

export function budgetVerdict({ overBudget }: MonthSummary, status: MonthStatus): Verdict {
  if (overBudget.length === 0) {
    const text = status === "running" ? "Chưa danh mục nào" : "Không danh mục nào";
    return { isGood: true, text: `${text} vượt ngân sách` };
  }
  const total = sumVnd(overBudget.map((item) => item.over));
  return {
    isGood: false,
    text: `${overBudget.length} danh mục vượt ngân sách, tổng ${formatVnd(total)}`,
  };
}

/** Null without an income: there is nothing to compare with. */
export function savingsVerdict(
  { savings, spentFromFunds }: MonthSummary,
  status: MonthStatus,
): Verdict | null {
  if (savings === null) return null;
  const { kept, planned } = savings;
  if (kept < 0) {
    return { isGood: false, text: `Chi nhiều hơn thu nhập ${formatVnd(negateVnd(kept))}` };
  }
  if (kept >= planned) {
    const left = formatVnd(subVnd(kept, planned));
    return {
      isGood: true,
      text:
        status === "running"
          ? `Còn chi được ${left} mà vẫn để dành đủ như dự tính`
          : "Để dành đủ như dự tính",
    };
  }
  const fromFunds = spentFromFunds > 0 ? ` (đã chi từ quỹ ${formatVnd(spentFromFunds)})` : "";
  return {
    isGood: false,
    text: `Để dành ít hơn dự tính ${formatVnd(subVnd(planned, kept))}${fromFunds}`,
  };
}

/** What went in and out of a fund. Only closing the month makes a contribution. */
export function fundText({ assigned, spent, moved }: FundResult, status: MonthStatus): string {
  const contributed = status === "closed" ? "Góp" : "Dự tính góp";
  const parts = [
    assigned === 0 ? null : `${contributed} ${formatVnd(assigned)}`,
    spent === 0 ? null : `Chi ${formatVnd(spent)}`,
    moved === 0 ? null : `Điều chỉnh ${signedVnd(moved)}`,
  ].filter((part) => part !== null);
  return parts.length === 0 ? "Không thay đổi trong tháng" : parts.join(" · ");
}

export type NoteInput = {
  status: MonthStatus;
  /** Calendar day in Vietnam. */
  today: string;
  carriedIn: Vnd;
  pendingCount: number;
};

/** What the reader has to know to read the numbers right. */
export function summaryNotes(
  { savings, funds }: MonthSummary,
  { status, today, carriedIn, pendingCount }: NoteInput,
): string[] {
  return [
    status === "running"
      ? `Tính đến ${shortDay(today)}, tháng chưa hết nên các số còn thay đổi.`
      : null,
    status === "open" ? "Tháng chưa đóng nên số dư quỹ còn thay đổi." : null,
    funds.some((fund) => fund.planned > 0)
      ? "Số dư quỹ chưa gồm phần dự tính góp, chỉ tính khi đóng tháng."
      : null,
    savings === null ? "Chưa nhập thu nhập nên chưa tính được phần để dành." : null,
    carriedIn > 0
      ? `Tháng trước vượt chi ${formatVnd(carriedIn)}, ${status === "closed" ? "đã" : "sẽ"} trừ khi đóng tháng này, không tính trong các số ở đây.`
      : null,
    pendingCount > 0 ? `Chưa tính ${pendingCount} khoản chưa chọn danh mục.` : null,
  ].filter((note) => note !== null);
}

/** The note of an expense, or the name of its envelope, and when it was. */
export function expenseText(
  expense: LargeExpense,
  envelopeName: string,
): { title: string; detail: string } {
  const day = shortDay(localDayOf(new Date(expense.occurredAt)));
  const note = expense.note?.trim();
  return note
    ? { title: note, detail: `${envelopeName} · ${day}` }
    : { title: envelopeName, detail: day };
}
