import { z } from "zod";

import { toVnd, type Vnd } from "./vnd";

/** Percentage from 0 to 100 with at most two decimals, like `numeric(5,2)` in the database. */
export const PctSchema = z
  .number()
  .min(0)
  .max(100)
  .refine((pct) => Math.abs(pct * 100 - Math.round(pct * 100)) < 1e-6, "At most two decimals");

/** Percent as an integer number of hundredths, so sums and products stay exact. */
export function toBasisPoints(pct: number): number {
  return Math.round(pct * 100);
}

/** Exact sum of percentages: `sumPct([33.33, 66.67])` is 100. */
export function sumPct(pcts: readonly number[]): number {
  return pcts.reduce((sum, pct) => sum + toBasisPoints(pct), 0) / 100;
}

/** `pct` of a non-negative amount, rounded half up to thousands (plan §3.4). */
export function pctOfVnd(amount: Vnd, pct: number): Vnd {
  if (amount < 0) throw new RangeError("pctOfVnd needs a non-negative amount");
  const divisor = 10_000_000n; // 10,000 basis points × 1,000 đ
  const thousands = (BigInt(amount) * BigInt(toBasisPoints(pct)) + divisor / 2n) / divisor;
  return toVnd(Number(thousands * 1000n));
}

/**
 * `part` as a percentage of `total`, rounded half up to two decimals: 1,000,000 of 3,000,000 is
 * 33.33. Above 100 when `part` is the larger one; null when `total` is zero.
 */
export function pctFromVnd(part: Vnd, total: Vnd): number | null {
  if (part < 0 || total < 0) throw new RangeError("pctFromVnd needs non-negative amounts");
  if (total === 0) return null;
  const divisor = 2n * BigInt(total);
  const basisPoints = (2n * BigInt(part) * 10_000n + BigInt(total)) / divisor;
  return Number(basisPoints) / 100;
}
