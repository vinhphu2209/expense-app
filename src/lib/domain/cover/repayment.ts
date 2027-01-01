import { z } from "zod";

import {
  addVnd,
  minVnd,
  negateVnd,
  positiveVnd,
  subVnd,
  sumVnd,
  type Vnd,
  VndAmountSchema,
  VndPlannedSchema,
  ZERO_VND,
} from "../money";
import { addMonths, type MonthKey, MonthKeySchema } from "../time";

/** A shortfall paid back monthly: the payer's budget gives the fund `monthly` until `total`. */
export const RepaymentSchema = z.object({
  id: z.uuid(),
  payerId: z.uuid(),
  fundId: z.uuid(),
  /** The envelope that the fund covered; null when the fund itself is below zero, or for a loan. */
  coveredId: z.uuid().nullable(),
  /** Set for a loan: the month whose overspending the fund paid when it was closed (ADR-0026). */
  closedMonth: MonthKeySchema.nullable(),
  total: VndAmountSchema,
  monthly: VndAmountSchema,
  paid: VndPlannedSchema,
  /** The part of `paid` in months after the one on the screen. */
  paidLater: VndPlannedSchema,
  firstMonth: MonthKeySchema,
  isStopped: z.boolean(),
});
export type Repayment = z.infer<typeof RepaymentSchema>;

/** `month` is the month of the shortfall; the first installment is in the next one. */
export const StartRepaymentSchema = z
  .object({
    id: z.uuid(),
    month: MonthKeySchema,
    payerId: z.uuid(),
    fundId: z.uuid(),
    coveredId: z.uuid().nullable(),
    total: VndAmountSchema,
    monthly: VndAmountSchema,
  })
  .refine(({ payerId, fundId, coveredId }) => fundId !== payerId && fundId !== coveredId, {
    message: "A fund cannot pay itself back",
    path: ["fundId"],
  })
  .refine(({ total, monthly }) => monthly <= total, {
    message: "An installment cannot be more than the total",
    path: ["monthly"],
  });
export type StartRepaymentInput = z.input<typeof StartRepaymentSchema>;

/** What is paid back: a fund that covered an envelope, or (coveredId null) a fund below zero. */
export type Debt = { fundId: string; coveredId: string | null; owed: Vnd };

export function isRunning(plan: Repayment): boolean {
  return !plan.isStopped && plan.paid < plan.total;
}

/** What a plan still moves after the month on the screen, planned months included. */
export function leftAfterMonth(plan: Repayment): Vnd {
  return addVnd(plan.isStopped ? ZERO_VND : subVnd(plan.total, plan.paid), plan.paidLater);
}

/**
 * What a cover or a new plan may still pay of a shortfall in `month`: zero while a plan runs, and less when
 * later months already paid a part back. The database checks the same.
 */
export function openDebt(debt: Debt, plans: readonly Repayment[], month: MonthKey): Vnd {
  const own = plans.filter(
    (plan) =>
      plan.fundId === debt.fundId &&
      // What a fund lent is not the debt of a fund below zero.
      plan.closedMonth === null &&
      plan.coveredId === debt.coveredId &&
      (debt.coveredId === null || plan.firstMonth === addMonths(month, 1)),
  );
  if (own.some(isRunning)) return ZERO_VND;
  return positiveVnd(subVnd(debt.owed, sumVnd(own.map((plan) => plan.paidLater))));
}

/**
 * What no plan pays back of a fund below zero: what a surplus may refill (ADR-0028). Unlike a cover,
 * which has to wait for a running plan, it also fills what goes beyond the plan.
 */
export function unplannedShortfall(fundId: string, balance: Vnd, plans: readonly Repayment[]): Vnd {
  const planned = plans
    // What a fund lent or gave an envelope is not its own shortfall.
    .filter(
      (plan) => plan.fundId === fundId && plan.coveredId === null && plan.closedMonth === null,
    )
    .map(leftAfterMonth);
  return positiveVnd(subVnd(negateVnd(balance), sumVnd(planned)));
}

/**
 * Months until the contribution and the running plans bring a fund back to zero; null when they
 * never do. A plan ends at its total, and a plan that this fund pays takes money out.
 */
export function monthsToRefill(
  { fundId, owed }: Debt,
  contribution: Vnd,
  plans: readonly Repayment[],
): number | null {
  const flows = plans
    .filter((plan) => plan.fundId === fundId || plan.payerId === fundId)
    .map((plan) => ({
      isIn: plan.fundId === fundId,
      monthly: plan.monthly,
      left: leftAfterMonth(plan),
    }));
  let short = owed;
  for (let months = 1; months <= 1200; months += 1) {
    short = subVnd(short, contribution);
    let isPaying = false;
    for (const flow of flows) {
      const amount = minVnd(flow.monthly, flow.left);
      flow.left = subVnd(flow.left, amount);
      isPaying ||= amount > 0;
      short = flow.isIn ? subVnd(short, amount) : addVnd(short, amount);
    }
    if (short <= 0) return months;
    if (!isPaying && contribution <= 0) return null;
  }
  return null;
}
