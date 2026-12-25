import type { Envelope } from "../envelopes";
import {
  addVnd,
  minVnd,
  monthsToPay,
  negateVnd,
  pctOfVnd,
  positiveVnd,
  subVnd,
  type Vnd,
  ZERO_VND,
} from "../money";
import type { EnvelopeMonth, MonthOverview } from "../month-close";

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
 * Months until the contributions alone bring a fund back to zero; null when it gets none. Next
 * month's contribution is the planned one, or this month's percentage: an override is not copied.
 */
export function monthsToRefill(
  { envelope, short }: ShortItem,
  thisMonth: Pick<MonthOverview, "income" | "lines">,
  nextMonth: Pick<MonthOverview, "lines"> | null,
): number | null {
  const lineIn = (lines: readonly EnvelopeMonth[]) =>
    lines.find((line) => line.envelopeId === envelope.id);
  const contribution = nextMonth
    ? lineIn(nextMonth.lines)?.assigned
    : pctOfVnd(thisMonth.income, lineIn(thisMonth.lines)?.pct ?? 0);
  return monthsToPay(short, contribution ?? ZERO_VND);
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
