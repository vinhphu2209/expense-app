import { localHourOf } from "../time";

export type EnvelopeUse = { envelopeId: string; occurredAt: Date };

const DAY_MS = 24 * 60 * 60 * 1000;
const HALF_LIFE_DAYS = 30;
const SAME_TIME_HOURS = 2;
const SAME_TIME_BONUS = 2;

/** Envelope ids for the Quick-add chips: often used, recently, and around this time of day first. */
export function rankEnvelopes(history: readonly EnvelopeUse[], now: Date): string[] {
  const hour = localHourOf(now);
  const scores = new Map<string, number>();
  for (const use of history) {
    const ageDays = Math.max(0, now.getTime() - use.occurredAt.getTime()) / DAY_MS;
    const gap = Math.abs(localHourOf(use.occurredAt) - hour);
    const sameTime = Math.min(gap, 24 - gap) <= SAME_TIME_HOURS;
    const score = 0.5 ** (ageDays / HALF_LIFE_DAYS) * (sameTime ? 1 + SAME_TIME_BONUS : 1);
    scores.set(use.envelopeId, (scores.get(use.envelopeId) ?? 0) + score);
  }
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
