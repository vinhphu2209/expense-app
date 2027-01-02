import { z } from "zod";

import {
  addVnd,
  negateVnd,
  subVnd,
  sumVnd,
  type Vnd,
  VndPlannedSchema,
  VndSchema,
  ZERO_VND,
} from "../money";
import { type EnvelopeMonth, monthNet, toRegularResult } from "../month-close";
import { MonthKeySchema } from "../time";

const AmountsSchema = z.array(z.object({ id: z.uuid(), amount: VndPlannedSchema })).max(100);

/** What the user has and owes when a month is started over (ADR-0029). Debts are positive. */
export const StartOverSchema = z
  .object({
    month: MonthKeySchema,
    /** Money in each account that holds money. */
    assets: AmountsSchema,
    /** What is owed on each liability account. */
    debts: AmountsSchema,
    /** What is saved in each fund, without the planned contribution. */
    funds: AmountsSchema,
    /** Income that still has to arrive this month. */
    incoming: VndPlannedSchema,
    /** The part of the debts that is paid from this month's money. */
    debtNow: VndPlannedSchema,
    /** The result on the screen, so that nothing else is saved when the numbers changed. */
    expectedIncome: VndSchema,
  })
  .refine(({ debts, debtNow }) => subVnd(sumVnd(debts.map((debt) => debt.amount)), debtNow) >= 0, {
    message: "Not more than is owed",
    path: ["debtNow"],
  });
export type StartOverInput = z.input<typeof StartOverSchema>;

/**
 * What the regular envelopes already used of the month's budget: spending, what was moved out by
 * hand, and overspending of the month before. The accounts no longer hold this money, but the budget
 * of the month still has to cover it. Below zero when funds gave them more than they spent.
 */
export function usedThisMonth(regular: readonly EnvelopeMonth[], carriedIn: Vnd): Vnd {
  const withoutBudget = regular.map((line) => toRegularResult({ ...line, assigned: ZERO_VND }));
  return negateVnd(monthNet(withoutBudget, carriedIn));
}

/**
 * The income to divide over the month's budget, so that funds and budgets add up to the real money.
 * Below zero when the funds and debts ask for more than there is.
 *
 * @example 10,000,000 in MoMo, 1,000,000 debt, 4,000,000 in funds, 500,000 spent → 5,500,000
 */
export function startOverIncome(
  {
    assets,
    funds,
    incoming,
    debtNow,
  }: {
    assets: readonly { amount: Vnd }[];
    funds: readonly { amount: Vnd }[];
    incoming: Vnd;
    debtNow: Vnd;
  },
  used: Vnd,
): Vnd {
  const has = sumVnd([...assets.map((asset) => asset.amount), incoming, used]);
  const kept = addVnd(sumVnd(funds.map((fund) => fund.amount)), debtNow);
  return subVnd(has, kept);
}

/**
 * The movement that makes a fund hold `saved`, with the whole planned contribution on top. Unlike
 * `totalWithSaved`, a plan that was already used is given back: starting over forgets the past.
 */
export function resetFundChange(
  { available, planned }: Pick<EnvelopeMonth, "available" | "planned">,
  saved: Vnd,
): Vnd {
  return subVnd(saved, subVnd(available, planned));
}
