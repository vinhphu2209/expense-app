import type { Envelope } from "../envelopes";
import { addVnd, negateVnd, positiveVnd, subVnd, sumVnd, type Vnd, ZERO_VND } from "../money";
import type { MonthOverview } from "./overview";
import { monthNet, toRegularResult } from "./plan-month-close";

/** One envelope gave another: a cover, its undo or an installment. */
export type EnvelopeTransfer = { fromId: string; toId: string; amount: Vnd };

/**
 * What can still be spent in a month without touching the funds. Every amount is zero or more.
 *
 * `toFunds` is what the funds get this month: planned, less `givenByFunds`, what they already gave to
 * regular envelopes. A cover therefore does not change how much ends up in the funds.
 */
export type SpendingRoom = { toFunds: Vnd; givenByFunds: Vnd } & (
  | { kind: "left"; left: Vnd }
  /** Overspent by `over`, which the fund contributions can cover: `fundsLeft` remains. */
  | { kind: "funds_short"; over: Vnd; fundsLeft: Vnd }
  /** Overspent by `over`: all of the fund contributions and `beyondFunds` more. */
  | { kind: "over"; over: Vnd; beyondFunds: Vnd }
);

/**
 * Uses the net of the month close, so the budget page and the close always agree. Spending from a
 * fund does not count: it lowers the balance of that fund. `moved` of a fund is not used, because it
 * also holds balances set by hand.
 *
 * @example regular budgets 7,000,000, spent 8,000,000, to funds 3,000,000 → funds_short, 2,000,000 left
 */
export function spendingRoom(
  { lines, carriedIn }: Pick<MonthOverview, "lines" | "carriedIn">,
  envelopes: readonly Envelope[],
  transfers: readonly EnvelopeTransfer[],
): SpendingRoom {
  const fundIds = new Set(envelopes.filter((e) => e.isFund).map((e) => e.id));
  const planned = sumVnd(lines.filter((l) => fundIds.has(l.envelopeId)).map((l) => l.assigned));
  // Negative when installments paid the funds more than the funds gave.
  const given = transfers.reduce((total, { fromId, toId, amount }) => {
    if (fundIds.has(fromId) === fundIds.has(toId)) return total;
    return fundIds.has(fromId) ? addVnd(total, amount) : subVnd(total, amount);
  }, ZERO_VND);
  const funds = {
    // Funds can give more than this month's contributions, from their older balance.
    toFunds: positiveVnd(subVnd(planned, given)),
    givenByFunds: positiveVnd(given),
  };

  const regular = lines.filter((line) => !fundIds.has(line.envelopeId)).map(toRegularResult);
  const net = monthNet(regular, carriedIn);
  if (net >= 0) return { ...funds, kind: "left", left: net };

  const over = negateVnd(net);
  return over < funds.toFunds
    ? { ...funds, kind: "funds_short", over, fundsLeft: subVnd(funds.toFunds, over) }
    : { ...funds, kind: "over", over, beyondFunds: subVnd(over, funds.toFunds) };
}
