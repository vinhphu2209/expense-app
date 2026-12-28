import type { Envelope } from "../envelopes";
import { addVnd, negateVnd, subVnd, sumVnd, type Vnd } from "../money";
import type { MonthOverview } from "./overview";
import { monthNet } from "./plan-month-close";

/**
 * What can still be spent in a month without touching the funds. Every amount is zero or more.
 * `toFunds` is what the budget gives to the funds this month.
 */
export type SpendingRoom =
  | { kind: "left"; left: Vnd; toFunds: Vnd }
  /** Overspent by `over`, which this month's fund contributions can cover: `fundsLeft` remains. */
  | { kind: "funds_short"; over: Vnd; toFunds: Vnd; fundsLeft: Vnd }
  /** Overspent by `over`: all of the fund contributions and `beyondFunds` more. */
  | { kind: "over"; over: Vnd; toFunds: Vnd; beyondFunds: Vnd };

/**
 * Uses the net of the month close, so the budget page and the close always agree. Spending from a
 * fund does not count: it lowers the balance of that fund.
 *
 * @example regular budgets 7,000,000, spent 8,000,000, to funds 3,000,000 → funds_short, 2,000,000 left
 */
export function spendingRoom(
  { lines, carriedIn }: Pick<MonthOverview, "lines" | "carriedIn">,
  envelopes: readonly Envelope[],
): SpendingRoom {
  const fundIds = new Set(envelopes.filter((e) => e.isFund).map((e) => e.id));
  const toFunds = sumVnd(lines.filter((l) => fundIds.has(l.envelopeId)).map((l) => l.assigned));
  const regular = lines
    .filter((line) => !fundIds.has(line.envelopeId))
    .map(({ envelopeId, assigned, moved, spent }) => ({
      envelopeId,
      assigned: addVnd(assigned, moved),
      spent,
    }));
  const net = monthNet(regular, carriedIn);
  if (net >= 0) return { kind: "left", left: net, toFunds };

  const over = negateVnd(net);
  return over < toFunds
    ? { kind: "funds_short", over, toFunds, fundsLeft: subVnd(toFunds, over) }
    : { kind: "over", over, toFunds, beyondFunds: subVnd(over, toFunds) };
}
