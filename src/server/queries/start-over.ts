import {
  type Account,
  type Envelope,
  type EnvelopeMonth,
  isRunning,
  type MonthKey,
  monthNet,
  monthRange,
  savedBeforePlan,
  toRegularResult,
  usedThisMonth,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import type { SessionClient } from "../session";
import { getRepayments } from "./cover";
import { countPending, getActiveMonth, getMonthOverview, getMonthToClose } from "./months";
import { getAccounts, getEnvelopes } from "./reference";

import "server-only";

export type StartOverData = {
  month: MonthKey;
  /** An earlier month that is still open. Its close would change the fund balances again. */
  openMonth: MonthKey | null;
  /** Expenses without an envelope. They would be taken off the new budget later. */
  pending: number;
  accounts: Account[];
  envelopes: Envelope[];
  lines: EnvelopeMonth[];
  /** Active funds, and archived ones that still hold or miss money. */
  funds: { envelope: Envelope; saved: Vnd }[];
  /** What the month already used of its budget. */
  used: Vnd;
  /** The result of the month so far; the database checks that it did not change. */
  net: Vnd;
  hasRepayments: boolean;
};

/** Everything that starting a month over needs, for both the screen and the real thing. */
export async function getStartOver(supabase: SessionClient, now: Date): Promise<StartOverData> {
  const month = await getActiveMonth(supabase, now);
  const [toClose, pending, accounts, envelopes, overview, repayments] = await Promise.all([
    getMonthToClose(supabase),
    countPending(supabase, monthRange(month).to),
    getAccounts(supabase),
    getEnvelopes(supabase),
    getMonthOverview(supabase, month),
    getRepayments(supabase, month),
  ]);
  const lines = overview?.lines ?? [];
  const lineById = new Map(lines.map((line) => [line.envelopeId, line]));
  const funds = envelopes.flatMap((envelope) => {
    const line = lineById.get(envelope.id);
    if (!envelope.isFund || !line) return [];
    const saved = savedBeforePlan(line);
    return envelope.isArchived && saved === 0 ? [] : [{ envelope, saved }];
  });
  const fundIds = new Set(envelopes.filter((e) => e.isFund).map((e) => e.id));
  const regular = lines.filter((line) => !fundIds.has(line.envelopeId));
  const carriedIn = overview?.carriedIn ?? ZERO_VND;
  return {
    month,
    openMonth: toClose !== null && toClose < month ? toClose : null,
    pending,
    accounts,
    envelopes,
    lines,
    funds,
    used: usedThisMonth(regular, carriedIn),
    net: monthNet(regular.map(toRegularResult), carriedIn),
    hasRepayments: repayments.some(isRunning),
  };
}
