import {
  type Account,
  type Envelope,
  type EnvelopeAlert,
  formatVnd,
  localDayOf,
  parseVnd,
  type QuickTemplate,
  type SplitPart,
  type TransactionFields,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

export type QuickAddType = "expense" | "income" | "transfer";

export type EnvelopeGroup = {
  groupName: string;
  envelopes: Envelope[];
};

export type BuildQuickAddFieldsParams = {
  type: QuickAddType;
  digits: string;
  accountId: string | null;
  toAccountId: string | null;
  envelopeId: string | null;
  selectedDate: string | null;
  note: string;
  now: Date;
};

/** 12 digits = up to 999.999.999.999đ, well within Number.MAX_SAFE_INTEGER and mobile width. */
export const MAX_AMOUNT_DIGITS = 12;

const SINGLE_DIGIT = /^[0-9]$/;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function appendDigit(current: string, digit: string): string {
  if (!SINGLE_DIGIT.test(digit)) return current;
  if (current === "" && digit === "0") return "";
  if (current.length >= MAX_AMOUNT_DIGITS) return current;
  return `${current}${digit}`;
}

export function appendTripleZero(current: string): string {
  if (current === "") return "";
  if (current.length + 3 > MAX_AMOUNT_DIGITS) return current;
  return `${current}000`;
}

export function removeLastDigit(current: string): string {
  return current.slice(0, -1);
}

export function digitsFromVnd(amount: Vnd | undefined): string {
  if (amount === undefined || amount <= 0) return "";
  const digits = String(amount);
  // Cutting a longer amount would silently change it.
  return digits.length > MAX_AMOUNT_DIGITS ? "" : digits;
}

/** What the last chosen template filled in, and the account that was selected before it. */
export type TemplateFill = { digits: string | null; note: string; accountBefore: string | null };

type TemplateTarget = { digits: string; note: string; accountId: string | null };

/**
 * The entry after choosing a template. What the user typed stays where the template has nothing or
 * would overwrite a note; what an earlier template filled in never stays, because that would save
 * the wrong amount.
 */
export function applyTemplate(
  current: TemplateTarget,
  previous: TemplateFill | null,
  template: Pick<QuickTemplate, "label" | "amount" | "accountId">,
): TemplateTarget & { fill: TemplateFill } {
  const typedDigits = current.digits === previous?.digits ? "" : current.digits;
  const typedNote = current.note === previous?.note ? "" : current.note;
  const filledDigits = template.amount === null ? null : digitsFromVnd(template.amount);
  return {
    digits: filledDigits ?? typedDigits,
    note: typedNote.trim() === "" ? template.label : typedNote,
    accountId: template.accountId,
    fill: {
      digits: filledDigits,
      note: template.label,
      accountBefore: previous ? previous.accountBefore : current.accountId,
    },
  };
}

/** Templates whose envelope and account are both still in use. */
export function usableTemplates(
  templates: readonly QuickTemplate[],
  envelopes: readonly Envelope[],
  accounts: readonly Account[],
): QuickTemplate[] {
  return templates.filter(
    (template) =>
      envelopes.some((envelope) => envelope.id === template.envelopeId) &&
      accounts.some((account) => account.id === template.accountId),
  );
}

export function parseDigitAmount(digits: string): Vnd | null {
  if (digits === "") return null;
  return parseVnd(digits);
}

export function formatDigitDisplay(digits: string): string {
  const parsed = parseDigitAmount(digits);
  return formatVnd(parsed ?? ZERO_VND);
}

/**
 * Picks up to `limit` envelopes, starting with valid ids from `suggestedEnvelopeIds`
 * (best first, deduplicated) and filling the remaining slots from `envelopes` in order.
 */
export function pickTopEnvelopes(
  envelopes: readonly Envelope[],
  suggestedEnvelopeIds: readonly string[],
  limit = 6,
): Envelope[] {
  if (limit <= 0 || envelopes.length === 0) return [];

  const byId = new Map<string, Envelope>();
  for (const envelope of envelopes) {
    byId.set(envelope.id, envelope);
  }

  const picked: Envelope[] = [];
  const seen = new Set<string>();

  for (const id of suggestedEnvelopeIds) {
    if (picked.length >= limit) break;
    if (seen.has(id)) continue;
    const envelope = byId.get(id);
    if (!envelope) continue;
    seen.add(id);
    picked.push(envelope);
  }

  for (const envelope of envelopes) {
    if (picked.length >= limit) break;
    if (seen.has(envelope.id)) continue;
    seen.add(envelope.id);
    picked.push(envelope);
  }

  return picked;
}

/** Groups envelopes by `groupName` while preserving the order of groups and envelopes. */
export function groupEnvelopesByGroup(envelopes: readonly Envelope[]): EnvelopeGroup[] {
  const groups: EnvelopeGroup[] = [];
  const byName = new Map<string, EnvelopeGroup>();

  for (const envelope of envelopes) {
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

export function findDefaultAccountId(accounts: readonly Account[]): string | null {
  const defaultAccount = accounts.find((account) => account.isDefault);
  return defaultAccount?.id ?? accounts[0]?.id ?? null;
}

/** Finds a valid destination account distinct from `fromAccountId`. */
export function resolveTransferTarget(
  accounts: readonly Account[],
  fromAccountId: string | null,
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

/** Returns the previous calendar day ("YYYY-MM-DD") for a given "YYYY-MM-DD" string. */
export function previousCalendarDay(day: string): string {
  const match = ISO_DAY.exec(day);
  if (!match) return day;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, date - 1)).toISOString().slice(0, 10);
}

/** Formats "YYYY-MM-DD" as a compact Vietnamese date label like "24/12". */
export function formatShortDay(day: string): string {
  const match = ISO_DAY.exec(day);
  if (!match) return day;
  const month = match[2];
  const date = match[3];
  return `${date}/${month}`;
}

/**
 * Builds an ISO-8601 timestamp with offset for Quick-add.
 * Uses the exact current instant when no past date is chosen (or when the chosen date is today).
 */
export function buildOccurredAt(selectedDate: string | null, now: Date): string {
  if (selectedDate === null || selectedDate === localDayOf(now)) {
    return now.toISOString();
  }
  if (!ISO_DAY.test(selectedDate)) {
    return now.toISOString();
  }
  return `${selectedDate}T12:00:00+07:00`;
}

export type QuickAddDraft = Omit<BuildQuickAddFieldsParams, "now"> & {
  /** Set when the bill is split across envelopes. */
  parts?: readonly SplitPart[];
};

/** What was sent last and not yet confirmed as saved. */
export type SaveAttempt = { clientId: string; draftKey: string; now: Date };

/**
 * The attempt for the next save. While nothing is confirmed, the `clientId` stays the same so that
 * the server recognises a retry; an unchanged draft also keeps its time, so it stays the same entry.
 */
export function nextAttempt(
  previous: SaveAttempt | null,
  draft: QuickAddDraft,
  now: Date,
  newClientId: string,
): SaveAttempt {
  // "Today" on screen means another day after midnight.
  const draftKey = JSON.stringify([draft, localDayOf(now)]);
  if (previous?.draftKey === draftKey) return previous;
  return { clientId: previous?.clientId ?? newClientId, draftKey, now };
}

export function buildQuickAddFields(params: BuildQuickAddFieldsParams): TransactionFields | null {
  const amount = parseDigitAmount(params.digits);
  if (amount === null || params.accountId === null) return null;

  const trimmedNote = params.note.trim();
  const base = {
    amount,
    accountId: params.accountId,
    occurredAt: buildOccurredAt(params.selectedDate, params.now),
    note: trimmedNote.length > 0 ? trimmedNote : null,
  };

  if (params.type === "expense") {
    if (params.envelopeId === null) return null;
    return { type: "expense", ...base, envelopeId: params.envelopeId };
  }

  if (params.type === "income") {
    return { type: "income", ...base };
  }

  if (params.toAccountId === null || params.toAccountId === params.accountId) {
    return null;
  }
  return { type: "transfer", ...base, toAccountId: params.toAccountId };
}

export function quickAddSuccessMessage(type: QuickAddType, amount: Vnd): string {
  const formatted = formatVnd(amount);
  if (type === "income") return `Đã lưu thu nhập ${formatted}`;
  if (type === "transfer") return `Đã lưu chuyển khoản ${formatted}`;
  return `Đã lưu chi tiêu ${formatted}`;
}

/** Line about one envelope in the message after saving an expense. */
export function alertText(envelopeName: string, alert: EnvelopeAlert): string {
  if (alert.kind === "over") return `${envelopeName} đang âm ${formatVnd(alert.by)}`;
  return alert.left === 0
    ? `${envelopeName} đã dùng hết ngân sách`
    : `${envelopeName} đã dùng ${alert.pct}%, còn ${formatVnd(alert.left)}`;
}
