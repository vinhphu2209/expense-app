import { z } from "zod";

import { addVnd, negateVnd, subVnd, type Vnd } from "../money";

export const ALERT_PCT_OPTIONS = [50, 60, 70, 80, 90, 100] as const;

/** Share of an envelope from which saving an expense shows an alert, as the database allows it. */
export const AlertPctSchema = z.number().int().min(1).max(100);

/** `opening` is the old balance of a fund; zero for a regular envelope. */
export type EnvelopeMonthUse = { opening: Vnd; assigned: Vnd; moved: Vnd; spent: Vnd };

export type EnvelopeAlert =
  | { kind: "near"; pct: number; left: Vnd }
  /** `by` is how far below zero the envelope is. */
  | { kind: "over"; by: Vnd };

/** What to say about one envelope after an expense. */
export type EnvelopeState = { envelopeId: string; alert: EnvelopeAlert };

/**
 * Whether an envelope is nearly or fully used up; null when there is nothing to say.
 *
 * @example 850,000 spent of 1,000,000 with a threshold of 80 → near, 85%, 150,000 left
 */
export function envelopeAlert(use: EnvelopeMonthUse, thresholdPct: number): EnvelopeAlert | null {
  const budget = addVnd(addVnd(use.opening, use.assigned), use.moved);
  const left = subVnd(budget, use.spent);
  if (left < 0) return { kind: "over", by: negateVnd(left) };
  if (budget <= 0) return null;
  // Rounded down, so that 79.9% never shows as 80%.
  const pct = Number((BigInt(use.spent) * 100n) / BigInt(budget));
  return pct >= thresholdPct ? { kind: "near", pct, left } : null;
}
