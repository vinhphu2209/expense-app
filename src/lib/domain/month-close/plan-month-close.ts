import {
  addVnd,
  distributeByNeed,
  distributeVnd,
  minVnd,
  negateVnd,
  positiveVnd,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "../money";
import type {
  OverspendChoice,
  OverspendPart,
  OverspendPreset,
  ShortfallOption,
  SurplusOption,
} from "./options";
import type { EnvelopeMonth } from "./overview";

/** `assigned` includes money moved in or out by hand. */
export type RegularResult = { envelopeId: string; assigned: Vnd; spent: Vnd };

export type FundState = {
  envelopeId: string;
  /** Balance at month end, including this month's contribution and spending. */
  balance: Vnd;
  /** The part below zero that no repayment plan pays (zero or more): what `refill_first` refills. */
  shortfall: Vnd;
  targetAmount: Vnd | null;
  pourPct: number;
};

export type MonthCloseInput = {
  regular: readonly RegularResult[];
  funds: readonly FundState[];
  /** Overspend that the previous month pushed into this one (zero or more). */
  carriedIn: Vnd;
  surplus: SurplusOption;
  shortfall: ShortfallOption;
  /** How the overspend is covered; not used when there is none. */
  overspend: readonly OverspendPart[];
};

export type FundChange = { envelopeId: string; before: Vnd; change: Vnd; after: Vnd };
export type BudgetCut = { envelopeId: string; amount: Vnd };
export type Loan = Omit<Extract<OverspendPart, { kind: "loan" }>, "kind">;

export type MonthClosePlan = {
  /** Positive: surplus to pour. Negative: overspend to cover. */
  net: Vnd;
  funds: FundChange[];
  /** Surplus that no fund could take. */
  unassigned: Vnd;
  /** Overspend that no part covers yet; negative when the parts cover more than there is. */
  uncovered: Vnd;
  /** Overspend to subtract from next month's net. */
  carriedOut: Vnd;
  /** Overspend taken from next month's budgets, one entry per envelope. */
  cuts: BudgetCut[];
  loans: Loan[];
};

/** A regular envelope as the month close counts it: what was moved in or out changes its budget. */
export function toRegularResult({
  envelopeId,
  assigned,
  moved,
  spent,
}: EnvelopeMonth): RegularResult {
  return { envelopeId, assigned: addVnd(assigned, moved), spent };
}

/** Σ (assigned − spent) over regular envelopes, minus the overspend carried in (plan §3.5). */
export function monthNet(regular: readonly RegularResult[], carriedIn: Vnd): Vnd {
  return subVnd(sumVnd(regular.map((line) => subVnd(line.assigned, line.spent))), carriedIn);
}

/** Works out a month close without changing anything, for both the preview and the real close. */
export function planMonthClose(input: MonthCloseInput): MonthClosePlan {
  const net = monthNet(input.regular, input.carriedIn);
  return net >= 0 ? pourSurplus(net, input) : coverOverspend(net, input);
}

/** Everything is covered, exactly, and no fund gives more than it has. */
export function isReadyToClose(plan: MonthClosePlan): boolean {
  return plan.uncovered === 0 && plan.funds.every((fund) => fund.change >= 0 || fund.after >= 0);
}

function pourSurplus(net: Vnd, { funds, surplus, shortfall }: MonthCloseInput): MonthClosePlan {
  const refill = distributeByNeed(
    net,
    funds.map((fund) => ({
      id: fund.envelopeId,
      need: shortfall === "refill_first" ? fund.shortfall : ZERO_VND,
    })),
  );
  const refilled = new Map(refill.shares.map((share) => [share.id, share.amount]));
  const refillOf = (id: string): Vnd => refilled.get(id) ?? ZERO_VND;
  const { shares, remainder } = distributeVnd(
    refill.remainder,
    funds.map((fund) => ({
      id: fund.envelopeId,
      pct: fund.pourPct,
      cap:
        surplus === "redistribute" && fund.targetAmount !== null
          ? positiveVnd(subVnd(fund.targetAmount, addVnd(fund.balance, refillOf(fund.envelopeId))))
          : null,
    })),
  );
  return {
    net,
    funds: changeFunds(
      funds,
      new Map(shares.map(({ id, amount }) => [id, addVnd(refillOf(id), amount)])),
    ),
    unassigned: remainder,
    uncovered: ZERO_VND,
    carriedOut: ZERO_VND,
    cuts: [],
    loans: [],
  };
}

function coverOverspend(net: Vnd, { funds, overspend }: MonthCloseInput): MonthClosePlan {
  const given = new Map<string, Vnd>();
  const cuts = new Map<string, Vnd>();
  const loans: Loan[] = [];
  let carriedOut = ZERO_VND;
  for (const part of overspend) {
    if (part.kind === "next_month") {
      carriedOut = addVnd(carriedOut, part.amount);
    } else if (part.kind === "budget") {
      cuts.set(part.envelopeId, addVnd(cuts.get(part.envelopeId) ?? ZERO_VND, part.amount));
    } else {
      given.set(part.fundId, subVnd(given.get(part.fundId) ?? ZERO_VND, part.amount));
      if (part.kind === "loan") {
        const { fundId, amount, payerId, monthly } = part;
        loans.push({ fundId, amount, payerId, monthly });
      }
    }
  }
  // Counted from what really moves: a part for an unknown fund covers nothing.
  const changes = changeFunds(funds, given);
  const covered = sumVnd([
    negateVnd(sumVnd(changes.map((fund) => fund.change))),
    ...cuts.values(),
    carriedOut,
  ]);
  return {
    net,
    funds: changes,
    unassigned: ZERO_VND,
    uncovered: subVnd(negateVnd(net), covered),
    carriedOut,
    cuts: [...cuts].map(([envelopeId, amount]) => ({ envelopeId, amount })),
    loans,
  };
}

function changeFunds(funds: readonly FundState[], changes: ReadonlyMap<string, Vnd>): FundChange[] {
  return funds.map(({ envelopeId, balance }) => {
    const change = changes.get(envelopeId) ?? ZERO_VND;
    return { envelopeId, before: balance, change, after: addVnd(balance, change) };
  });
}

/** The parts of a preset for this month. They cover less than `missing` when funds have too little. */
export function presetParts(
  preset: OverspendPreset,
  missing: Vnd,
  funds: readonly FundState[],
): OverspendPart[] {
  if (missing <= 0) return [];
  switch (preset.kind) {
    case "next_month":
      return [{ kind: "next_month", amount: missing }];
    case "one_fund": {
      const balance = funds.find((fund) => fund.envelopeId === preset.fundId)?.balance ?? ZERO_VND;
      const amount = minVnd(missing, positiveVnd(balance));
      return amount > 0 ? [{ kind: "fund", fundId: preset.fundId, amount }] : [];
    }
    case "split_funds":
      return distributeVnd(
        missing,
        funds.map((fund) => ({
          id: fund.envelopeId,
          pct: fund.pourPct,
          cap: positiveVnd(fund.balance),
        })),
      ).shares.flatMap(({ id, amount }) =>
        amount > 0 ? [{ kind: "fund" as const, fundId: id, amount }] : [],
      );
  }
}

/**
 * The chosen preset, if the parts are what it fills in: one part can come from more than one preset.
 * Null for a combination.
 */
export function presetOf(
  choice: OverspendChoice | null,
  parts: readonly OverspendPart[],
  missing: Vnd,
  funds: readonly FundState[],
): OverspendPreset | null {
  if (choice === null || choice === "combined") return null;
  const first = parts[0];
  const preset: OverspendPreset =
    choice === "one_fund"
      ? { kind: choice, fundId: first?.kind === "fund" ? first.fundId : "" }
      : { kind: choice };
  const filled = presetParts(preset, missing, funds);
  const isSame =
    filled.length > 0 &&
    filled.length === parts.length &&
    filled.every((part) => parts.some((other) => isSameGift(part, other)));
  return isSame ? preset : null;
}

function isSameGift(a: OverspendPart, b: OverspendPart): boolean {
  if (a.kind === "fund") return b.kind === "fund" && a.fundId === b.fundId && a.amount === b.amount;
  return a.kind === "next_month" && b.kind === "next_month" && a.amount === b.amount;
}
