import { addVnd, minVnd, negateVnd, positiveVnd, subVnd, type Vnd } from "../money";

export type FundBalance = {
  /** Everything the fund can spend: `saved` + `plannedLeft`. Below zero when both are used up. */
  total: Vnd;
  /** What is really in the fund: contributions count only when their month is closed (ADR-0027). */
  saved: Vnd;
  /** The contributions of the months that are not closed. */
  planned: Vnd;
  /** The part of `planned` that is not used yet. */
  plannedLeft: Vnd;
};

/**
 * Splits what a fund can spend into what is saved and what is only planned. Spending uses the saved
 * money first, then the planned contribution.
 *
 * @example 200,000 to spend, 500,000 planned → nothing saved, 200,000 of the plan left
 */
export function fundBalance(total: Vnd, planned: Vnd): FundBalance {
  const beforePlan = subVnd(total, planned);
  const used = minVnd(planned, positiveVnd(negateVnd(beforePlan)));
  const plannedLeft = subVnd(planned, used);
  return { total, saved: subVnd(total, plannedLeft), planned, plannedLeft };
}

/**
 * What a fund can spend once its saved money is set to `saved` by hand. Above zero, the whole plan
 * comes on top. At zero, a plan that is partly or fully used stays used, so nothing is given back.
 */
export function totalWithSaved({ total, planned }: FundBalance, saved: Vnd): Vnd {
  if (saved > 0) return addVnd(saved, planned);
  return saved === 0 ? minVnd(planned, positiveVnd(total)) : saved;
}
