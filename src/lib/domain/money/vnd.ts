import { z } from "zod";

/** Integer Vietnamese đồng. Only this folder may do arithmetic on it (ADR-0004). */
export type Vnd = number & { readonly __brand: "Vnd" };

/** Checks and brands a number as VND. Throws on fractions and unsafe integers (programmer error). */
export function toVnd(value: number): Vnd {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Not a whole VND amount: ${value}`);
  return (value === 0 ? 0 : value) as Vnd;
}

export const ZERO_VND = toVnd(0);

/** Any VND value: balances and variances may be negative. */
export const VndSchema = z.number().int().transform(toVnd);
/** The amount of a money event: strictly positive. */
export const VndAmountSchema = z.number().int().positive().transform(toVnd);
/** A planned amount: zero or more. */
export const VndPlannedSchema = z.number().int().nonnegative().transform(toVnd);

export function addVnd(a: Vnd, b: Vnd): Vnd {
  return toVnd(a + b);
}

export function subVnd(a: Vnd, b: Vnd): Vnd {
  return toVnd(a - b);
}

export function negateVnd(a: Vnd): Vnd {
  return toVnd(-a);
}

export function sumVnd(values: readonly Vnd[]): Vnd {
  return values.reduce<Vnd>(addVnd, ZERO_VND);
}

/** The value, or zero when it is negative. */
export function positiveVnd(a: Vnd): Vnd {
  return a > 0 ? a : ZERO_VND;
}

export function minVnd(a: Vnd, b: Vnd): Vnd {
  return a < b ? a : b;
}

/** Months needed to pay `total` at `monthly` a month, the last one possibly smaller; null when never. */
export function monthsToPay(total: Vnd, monthly: Vnd): number | null {
  if (total <= 0) return 0;
  return monthly > 0 ? Math.ceil(total / monthly) : null;
}

/** Share of `total` in whole percent for progress bars; null when there is nothing to compare to. */
export function percentOfTotal(part: Vnd, total: Vnd): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}
