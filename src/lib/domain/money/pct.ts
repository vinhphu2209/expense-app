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
