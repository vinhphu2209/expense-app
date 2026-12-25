import {
  type Account,
  type Envelope,
  localDayOf,
  type MonthKey,
  parseVnd,
  sumVnd,
  type TransactionFields,
  type TransactionView,
  type Vnd,
} from "@/lib/domain";

export type TransactionTypeFilter = "all" | "expense" | "income" | "transfer";

export type TransactionFilters = {
  type: TransactionTypeFilter;
  accountId: string;
  envelopeId: string;
};

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilters = {
  type: "all",
  accountId: "",
  envelopeId: "",
};

export type DayGroup = {
  day: string;
  expenseTotal: Vnd;
  transactions: TransactionView[];
};

export type EnvelopeGroup = {
  groupName: string;
  envelopes: Envelope[];
};

export type BuildUpdateFieldsParams = {
  type: TransactionView["type"];
  amountText: string;
  accountId: string;
  toAccountId: string | null;
  envelopeId: string | null;
  dateDay: string;
  originalOccurredAt: string;
  note: string;
};

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEKDAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"] as const;

export function hasActiveFilters(filters: TransactionFilters): boolean {
  return filters.type !== "all" || filters.accountId !== "" || filters.envelopeId !== "";
}

export function filterTransactions(
  transactions: readonly TransactionView[],
  filters: TransactionFilters,
): TransactionView[] {
  return transactions.filter((transaction) => {
    if (filters.type !== "all" && transaction.type !== filters.type) {
      return false;
    }
    if (
      filters.accountId !== "" &&
      transaction.accountId !== filters.accountId &&
      transaction.toAccountId !== filters.accountId
    ) {
      return false;
    }
    if (filters.envelopeId !== "" && transaction.envelopeId !== filters.envelopeId) {
      return false;
    }
    return true;
  });
}

/** An expense without an envelope, sent by a Shortcut. No budget counts it until one is chosen. */
export function isPendingExpense(transaction: TransactionView): boolean {
  return transaction.type === "expense" && transaction.envelopeId === null;
}

/** Sums spending like the budget does: no income, no transfers and no expense that is pending. */
export function sumExpenseTransactions(transactions: readonly TransactionView[]): Vnd {
  const expenseAmounts: Vnd[] = [];
  for (const transaction of transactions) {
    if (transaction.type === "expense" && !isPendingExpense(transaction)) {
      expenseAmounts.push(transaction.amount);
    }
  }
  return sumVnd(expenseAmounts);
}

/** Returns the Vietnamese calendar day ("YYYY-MM-DD") for a transaction timestamp. */
export function transactionDayOf(occurredAt: string): string {
  return localDayOf(new Date(occurredAt));
}

/**
 * Groups transactions by Vietnamese calendar day (`localDayOf`), newest day first,
 * with each day's expense total computed via `sumVnd` over expenses only.
 */
export function groupTransactionsByDay(transactions: readonly TransactionView[]): DayGroup[] {
  const byDay = new Map<string, TransactionView[]>();

  for (const transaction of transactions) {
    const day = transactionDayOf(transaction.occurredAt);
    const bucket = byDay.get(day);
    if (bucket) {
      bucket.push(transaction);
    } else {
      byDay.set(day, [transaction]);
    }
  }

  return [...byDay.entries()]
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))
    .map(([day, items]) => ({
      day,
      expenseTotal: sumExpenseTransactions(items),
      transactions: items,
    }));
}

/** Formats a MonthKey ("2026-12-01") as "Tháng 12, 2026". */
export function formatMonthLabel(month: MonthKey): string {
  const year = month.slice(0, 4);
  const monthNumber = Number(month.slice(5, 7));
  return `Tháng ${monthNumber}, ${year}`;
}

/** Formats a Vietnamese calendar day ("2026-12-24") as "Thứ 5, 24/12". */
export function formatVietnameseDay(day: string): string {
  const match = ISO_DAY.exec(day);
  if (!match) return day;
  const month = match[2];
  const date = match[3];
  const weekdayIndex = new Date(`${day}T12:00:00Z`).getUTCDay();
  const weekday = WEEKDAYS[weekdayIndex];
  if (!weekday) return `${date}/${month}`;
  return `${weekday}, ${date}/${month}`;
}

/**
 * Groups envelopes by `groupName` for filter or edit pickers.
 * When `includeArchived` is false, archived envelopes are hidden unless currently assigned.
 */
export function groupEnvelopesForPicker(
  envelopes: readonly Envelope[],
  currentEnvelopeId: string | null,
  includeArchived: boolean,
): EnvelopeGroup[] {
  const groups: EnvelopeGroup[] = [];
  const byName = new Map<string, EnvelopeGroup>();

  for (const envelope of envelopes) {
    if (!includeArchived && envelope.isArchived && envelope.id !== currentEnvelopeId) {
      continue;
    }
    let group = byName.get(envelope.groupName);
    if (!group) {
      group = { groupName: envelope.groupName, envelopes: [] };
      byName.set(envelope.groupName, group);
      groups.push(group);
    }
    group.envelopes.push(envelope);
  }

  return groups;
}

export function resolveEditTransferTarget(
  accounts: readonly Account[],
  fromAccountId: string,
  preferredToId: string | null,
): string | null {
  if (
    preferredToId !== null &&
    preferredToId !== fromAccountId &&
    accounts.some((account) => account.id === preferredToId)
  ) {
    return preferredToId;
  }
  const alternative = accounts.find((account) => account.id !== fromAccountId);
  return alternative?.id ?? null;
}

export function buildUpdateFields(params: BuildUpdateFieldsParams): TransactionFields | null {
  const amount = parseVnd(params.amountText);
  if (amount === null || params.accountId === "" || !ISO_DAY.test(params.dateDay)) {
    return null;
  }

  const originalDate = new Date(params.originalOccurredAt);
  const originalDay = localDayOf(originalDate);
  const occurredAt =
    params.dateDay === originalDay
      ? originalDate.toISOString()
      : `${params.dateDay}T12:00:00+07:00`;

  const trimmedNote = params.note.trim();
  const base = {
    amount,
    accountId: params.accountId,
    occurredAt,
    note: trimmedNote.length > 0 ? trimmedNote : null,
  };

  if (params.type === "expense") {
    if (params.envelopeId === null || params.envelopeId === "") return null;
    return { type: "expense", ...base, envelopeId: params.envelopeId };
  }

  if (params.type === "income") {
    return { type: "income", ...base };
  }

  if (
    params.toAccountId === null ||
    params.toAccountId === "" ||
    params.toAccountId === params.accountId
  ) {
    return null;
  }
  return { type: "transfer", ...base, toAccountId: params.toAccountId };
}
