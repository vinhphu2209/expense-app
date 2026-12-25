import {
  addVnd,
  distributeVnd,
  negateVnd,
  positiveVnd,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "../money";
import type { OverspendOption, SurplusOption } from "./options";

/** `assigned` includes money moved in or out by hand. */
export type RegularResult = { envelopeId: string; assigned: Vnd; spent: Vnd };

export type FundState = {
  envelopeId: string;
  /** Balance at month end, including this month's contribution and spending. */
  balance: Vnd;
  targetAmount: Vnd | null;
  pourPct: number;
};

export type MonthCloseInput = {
  regular: readonly RegularResult[];
  funds: readonly FundState[];
  /** Overspend that the previous month pushed into this one (zero or more). */
  carriedIn: Vnd;
  surplus: SurplusOption;
  /** Null: the user has not chosen yet, so all overspend is uncovered. */
  overspend: OverspendOption | null;
};

export type FundChange = { envelopeId: string; before: Vnd; change: Vnd; after: Vnd };

export type MonthClosePlan = {
  /** Positive: surplus to pour. Negative: overspend to handle. */
  net: Vnd;
  funds: FundChange[];
  /** Surplus that no fund could take. */
  unassigned: Vnd;
  /** Overspend that the option cannot cover. The month cannot be closed while there is any. */
  uncovered: Vnd;
  /** Overspend to subtract from next month's net. */
  carriedOut: Vnd;
};

/** Σ (assigned − spent) over regular envelopes, minus the overspend carried in (plan §3.5). */
export function monthNet(regular: readonly RegularResult[], carriedIn: Vnd): Vnd {
  return subVnd(sumVnd(regular.map((line) => subVnd(line.assigned, line.spent))), carriedIn);
}

/** Works out a month close without changing anything, for both the preview and the real close. */
export function planMonthClose(input: MonthCloseInput): MonthClosePlan {
  const { funds, surplus, overspend } = input;
  const net = monthNet(input.regular, input.carriedIn);
  const result = (
    changes: ReadonlyMap<string, Vnd>,
    rest: Partial<Pick<MonthClosePlan, "unassigned" | "uncovered" | "carriedOut">>,
  ): MonthClosePlan => ({
    net,
    funds: funds.map(({ envelopeId, balance }) => {
      const change = changes.get(envelopeId) ?? ZERO_VND;
      return { envelopeId, before: balance, change, after: addVnd(balance, change) };
    }),
    unassigned: ZERO_VND,
    uncovered: ZERO_VND,
    carriedOut: ZERO_VND,
    ...rest,
  });

  if (net >= 0) {
    const { shares, remainder } = distributeVnd(
      net,
      funds.map((fund) => ({
        id: fund.envelopeId,
        pct: fund.pourPct,
        cap:
          surplus === "redistribute" && fund.targetAmount !== null
            ? positiveVnd(subVnd(fund.targetAmount, fund.balance))
            : null,
      })),
    );
    return result(new Map(shares.map((s) => [s.id, s.amount])), { unassigned: remainder });
  }

  const missing = negateVnd(net);
  if (overspend === null) return result(new Map(), { uncovered: missing });
  switch (overspend.kind) {
    case "next_month":
      return result(new Map(), { carriedOut: missing });
    case "one_fund":
    case "split_funds": {
      const { shares, remainder } = distributeVnd(
        missing,
        funds.map((fund) => ({
          id: fund.envelopeId,
          pct:
            overspend.kind === "split_funds"
              ? fund.pourPct
              : fund.envelopeId === overspend.fundId
                ? 100
                : 0,
          cap: positiveVnd(fund.balance),
        })),
      );
      return result(new Map(shares.map((s) => [s.id, negateVnd(s.amount)])), {
        uncovered: remainder,
      });
    }
  }
}
