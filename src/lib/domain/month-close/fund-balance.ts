import { minVnd, negateVnd, positiveVnd, subVnd, type Vnd } from "../money";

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
