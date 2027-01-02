import {
  type Account,
  type Envelope,
  type EnvelopeMonth,
  type MonthKey,
  monthRange,
  resetFundChange,
  usedThisMonth,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

import type { SessionClient } from "../session";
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
  funds: { envelope: Envelope; line: EnvelopeMonth }[];
  used: Vnd;
};

/** Everything that starting a month over needs, for both the screen and the real thing. */
export async function getStartOver(supabase: SessionClient, now: Date): Promise<StartOverData> {
  const month = await getActiveMonth(supabase, now);
  const [toClose, pending, accounts, envelopes, overview] = await Promise.all([
    getMonthToClose(supabase),
    countPending(supabase, monthRange(month).to),
    getAccounts(supabase),
    getEnvelopes(supabase),
    getMonthOverview(supabase, month),
  ]);
  const lines = overview?.lines ?? [];
  const lineById = new Map(lines.map((line) => [line.envelopeId, line]));
  const funds = envelopes.flatMap((envelope) => {
    const line = lineById.get(envelope.id);
    if (!envelope.isFund || !line) return [];
    const isEmpty = resetFundChange(line, ZERO_VND) === 0;
    return envelope.isArchived && isEmpty ? [] : [{ envelope, line }];
  });
  const fundIds = new Set(envelopes.filter((e) => e.isFund).map((e) => e.id));
  return {
    month,
    openMonth: toClose !== null && toClose < month ? toClose : null,
    pending,
    accounts,
    envelopes,
    lines,
    funds,
    used: usedThisMonth(
      lines.filter((line) => !fundIds.has(line.envelopeId)),
      overview?.carriedIn ?? ZERO_VND,
    ),
  };
}
