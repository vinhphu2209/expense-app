import type { Envelope } from "../envelopes";
import {
  addVnd,
  minVnd,
  negateVnd,
  pctOfVnd,
  positiveVnd,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "../money";
import type { EnvelopeMonth, MonthOverview } from "../month-close";
import { addMonths } from "../time";
import { isRunning, leftAfterMonth, type Repayment } from "./repayment";

/** An envelope or fund below zero. */
export type ShortItem = {
  envelope: Envelope;
  /** How far below zero, as a positive amount. */
  short: Vnd;
};

export type CoverSource = { envelope: Envelope; available: Vnd };

/** What one envelope gave another by hand in a month. */
export type Cover = { fromId: string; toId: string; amount: Vnd };

type Line = Pick<EnvelopeMonth, "envelopeId" | "available">;

/** Everything below zero, in display order. An archived envelope still has to be covered. */
export function listShortItems(
  lines: readonly Line[],
  envelopes: readonly Envelope[],
): ShortItem[] {
  const lineById = new Map(lines.map((line) => [line.envelopeId, line]));
  return envelopes.flatMap((envelope) => {
    const line = lineById.get(envelope.id);
    if (!line || line.available >= 0) return [];
    return [{ envelope, short: negateVnd(line.available) }];
  });
}

/**
 * What every envelope gets next month: the planned budget, or this month's percentage, because a
 * typed amount is copied to the next month only as its percentage.
 */
export function nextContributions(
  thisMonth: Pick<MonthOverview, "income" | "lines">,
  nextMonth: Pick<MonthOverview, "lines"> | null,
): Map<string, Vnd> {
  return new Map(
    nextMonth
      ? nextMonth.lines.map((line) => [line.envelopeId, line.assigned])
      : thisMonth.lines.map((line) => [line.envelopeId, pctOfVnd(thisMonth.income, line.pct)]),
  );
}

/** What an envelope has to spend next month after the installments of its running plans. */
export function nextBudget(
  envelopeId: string,
  contributions: ReadonlyMap<string, Vnd>,
  plans: readonly Repayment[],
): Vnd {
  const installments = plans

    .filter((plan) => plan.payerId === envelopeId)
    .map((plan) => minVnd(plan.monthly, leftAfterMonth(plan)));
  return subVnd(contributions.get(envelopeId) ?? ZERO_VND, sumVnd(installments));
}

/**
 * What every envelope has to spend next month. A month that is planned already counts what was moved
 * in it, installments included; else what the database will take when it creates the month is taken
 * off (`fn_pay_installments`).
 */
export function nextBudgets(
  thisMonth: Pick<MonthOverview, "month" | "income" | "lines">,
  nextMonth: Pick<MonthOverview, "lines"> | null,
  plans: readonly Repayment[],
  envelopes: readonly Envelope[],
): Map<string, Vnd> {
  if (nextMonth) {
    return new Map(
      nextMonth.lines.map((line) => [line.envelopeId, addVnd(line.assigned, line.moved)]),
    );
  }
  const active = new Set(envelopes.filter((e) => !e.isArchived).map((e) => e.id));
  const paying = plans.filter(
    (plan) =>
      isRunning(plan) &&
      plan.firstMonth <= addMonths(thisMonth.month, 1) &&
      active.has(plan.payerId) &&
      active.has(plan.fundId),
  );
  return new Map(
    [...nextContributions(thisMonth, null)].map(([id, contribution]) => {
      const installments = paying
        .filter((plan) => plan.payerId === id)
        .map((plan) => minVnd(plan.monthly, subVnd(plan.total, plan.paid)));
      return [id, subVnd(contribution, sumVnd(installments))];
    }),
  );
}

/**
 * Everything that can give money: regular envelopes first, because funds are savings.
 * `fundAvailable` is what each fund can give without a later month going below zero.
 */
export function listSources(
  lines: readonly Line[],
  envelopes: readonly Envelope[],
  fundAvailable: ReadonlyMap<string, Vnd>,
): CoverSource[] {
  const lineById = new Map(lines.map((line) => [line.envelopeId, line]));
  return envelopes
    .flatMap((envelope) => {
      const available = envelope.isFund
        ? fundAvailable.get(envelope.id)
        : lineById.get(envelope.id)?.available;
      if (envelope.isArchived || available === undefined || available <= 0) return [];
      return [{ envelope, available }];
    })
    .toSorted((a, b) => Number(a.envelope.isFund) - Number(b.envelope.isFund));
}

/** The most a source can still give when the other sources already give `others`. */
export function mostFrom(available: Vnd, short: Vnd, others: Vnd): Vnd {
  return minVnd(available, positiveVnd(subVnd(short, others)));
}

/** Net amount per pair of envelopes; a pair that was fully undone is left out. */
export function listCovers(moves: readonly Cover[]): Cover[] {
  const byPair = new Map<string, Cover>();
  for (const { fromId, toId, amount } of moves) {
    const back = byPair.get(`${toId} ${fromId}`);
    if (back) {
      byPair.set(`${toId} ${fromId}`, { ...back, amount: subVnd(back.amount, amount) });
      continue;
    }
    const key = `${fromId} ${toId}`;
    const sum = byPair.get(key)?.amount;
    byPair.set(key, { fromId, toId, amount: sum === undefined ? amount : addVnd(sum, amount) });
  }
  return [...byPair.values()].flatMap((cover) => {
    if (cover.amount === 0) return [];
    if (cover.amount > 0) return [cover];
    return [{ fromId: cover.toId, toId: cover.fromId, amount: negateVnd(cover.amount) }];
  });
}
