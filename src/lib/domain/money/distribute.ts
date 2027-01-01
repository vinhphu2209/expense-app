import { toBasisPoints } from "./pct";
import { subVnd, sumVnd, toVnd, type Vnd, ZERO_VND } from "./vnd";

export type DistributionTarget = {
  id: string;
  /** Relative share in percent. Shares are normalised, so they need not add up to 100. */
  pct: number;
  /** The most this target can take; null means no limit. */
  cap: Vnd | null;
};

export type Distribution = {
  /** One entry per target, in input order, including zeros. */
  shares: { id: string; amount: Vnd }[];
  /** What no target could take. Shares plus remainder is exactly the amount. */
  remainder: Vnd;
};

export type DistributionNeed = { id: string; need: Vnd };

/** Largest-remainder split: whole đồng that add up to exactly `amount`. */
function splitExactly(amount: Vnd, weights: readonly number[]): Vnd[] {
  const total = BigInt(weights.reduce((sum, weight) => sum + weight, 0));
  const parts = weights.map((weight, index) => {
    const product = BigInt(amount) * BigInt(weight);
    return { index, floor: Number(product / total), rest: product % total };
  });
  let left = amount - parts.reduce((sum, part) => sum + part.floor, 0);
  const byRest = [...parts].sort((a, b) =>
    a.rest === b.rest ? a.index - b.index : a.rest > b.rest ? -1 : 1,
  );
  for (const part of byRest) {
    if (left === 0) break;
    part.floor += 1;
    left -= 1;
  }
  return parts.map((part) => toVnd(part.floor));
}

/**
 * Splits a non-negative amount by percentage. A target at its cap passes the rest on to the others.
 *
 * @example distributeVnd(toVnd(100), [{ id: "a", pct: 50, cap: toVnd(10) }, { id: "b", pct: 50, cap: null }])
 * // a: 10, b: 90, remainder: 0
 */
export function distributeVnd(amount: Vnd, targets: readonly DistributionTarget[]): Distribution {
  if (amount < 0) throw new RangeError("distributeVnd needs a non-negative amount");
  const taken = new Map<string, Vnd>(targets.map((target) => [target.id, ZERO_VND]));
  let open = targets.filter((t) => toBasisPoints(t.pct) > 0 && (t.cap === null || t.cap > 0));
  let left = amount;

  while (left > 0 && open.length > 0) {
    const split = splitExactly(
      left,
      open.map((t) => toBasisPoints(t.pct)),
    );
    const shares = open.map((target, index) => ({ target, share: split[index] ?? ZERO_VND }));
    const capped = shares.filter(({ target, share }) => target.cap !== null && share >= target.cap);
    if (capped.length === 0) {
      for (const { target, share } of shares) taken.set(target.id, share);
      left = ZERO_VND;
      break;
    }
    for (const { target } of capped) {
      const cap = target.cap ?? ZERO_VND;
      taken.set(target.id, cap);
      left = subVnd(left, cap);
    }
    const full = new Set(capped.map(({ target }) => target.id));
    open = open.filter((target) => !full.has(target.id));
  }

  const result = targets.map(({ id }) => ({ id, amount: taken.get(id) ?? ZERO_VND }));
  return { shares: result, remainder: subVnd(amount, sumVnd(result.map((share) => share.amount))) };
}

/**
 * Gives every target what it needs. When there is too little for all, each gets the same part of its
 * need. No target gets more than it needs.
 *
 * @example distributeByNeed(toVnd(100), [{ id: "a", need: toVnd(300) }, { id: "b", need: toVnd(100) }])
 * // a: 75, b: 25, remainder: 0
 */
export function distributeByNeed(amount: Vnd, targets: readonly DistributionNeed[]): Distribution {
  if (amount < 0 || targets.some((target) => target.need < 0)) {
    throw new RangeError("distributeByNeed needs non-negative amounts");
  }
  const needs = targets.map((target) => target.need);
  const total = sumVnd(needs);
  const given = amount < total ? splitExactly(amount, needs) : needs;
  return {
    shares: targets.map(({ id }, index) => ({ id, amount: given[index] ?? ZERO_VND })),
    remainder: subVnd(amount, sumVnd(given)),
  };
}
