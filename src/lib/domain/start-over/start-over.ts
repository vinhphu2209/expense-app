import { z } from "zod";

import { addVnd, negateVnd, subVnd, sumVnd, toVnd, type Vnd, VndSchema, ZERO_VND } from "../money";
import { type EnvelopeMonth, monthNet, toRegularResult } from "../month-close";
import { MonthKeySchema } from "../time";

/** What the amount fields accept: twelve digits. It also keeps every sum a safe integer. */
const MAX_AMOUNT = 999_999_999_999;
const AmountSchema = z.number().int().min(0).max(MAX_AMOUNT).transform(toVnd);

/** `before` is the balance that was on the screen; when it changed, nothing is saved. */
const AmountsSchema = z
  .array(z.object({ id: z.uuid(), before: VndSchema, amount: AmountSchema }))
  .max(100);

/** What the user has and owes when a month is started over (ADR-0029). Debts are positive. */
export const StartOverSchema = z
  .object({
    month: MonthKeySchema,
    /** Money in each account that holds money. */
    assets: AmountsSchema,
    /** What is owed on each liability account; `before` is its balance, below zero for a debt. */
    debts: AmountsSchema,
    /** What is saved in each fund, without the planned contribution. */
    funds: AmountsSchema,
    /** Income that still has to arrive this month. */
    incoming: AmountSchema,
    /** The part of the debts that is paid from this month's money. */
    debtNow: AmountSchema,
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
 * What a fund holds without this month's plan. Unlike `fundBalance`, a plan that refilled a fund
 * below zero does not hide the shortfall: starting over gives the whole plan back.
 */
export function savedBeforePlan({
  available,
  planned,
}: Pick<EnvelopeMonth, "available" | "planned">): Vnd {
  return subVnd(available, planned);
}
