import type { Envelope } from "../envelopes";
import { addVnd, minVnd, percentOfTotal, subVnd, sumVnd, type Vnd, ZERO_VND } from "../money";
import { fundBalance, type MonthOverview } from "../month-close";

/** `share` is the part of all spending in whole percent. */
export type SpendingItem = { envelope: Envelope; spent: Vnd; share: number };

export type OverBudgetItem = {
  envelope: Envelope;
  /**
   * The budget, less what was moved out of it: a budget cut, an installment or a gift to another
   * envelope. Money moved in is left out, because it covers overspending but does not undo it. Only
   * the net amount moved is known, so an envelope that was cut and later covered counts the difference.
   */
  planned: Vnd;
  spent: Vnd;
  over: Vnd;
};

export type FundResult = {
  envelope: Envelope;
  assigned: Vnd;
  spent: Vnd;
  /** By a month close, a cover, an installment or setting the balance by hand. */
  moved: Vnd;
  /** At the end of the month, without contributions of months that are not closed. */
  balance: Vnd;
  /** Contributions of months that are not closed. */
  planned: Vnd;
};

export type MonthSavings = {
  /** Income − all spending, spending from funds included. */
  kept: Vnd;
  /** What would be kept if the regular envelopes were used up and the funds were left alone. */
  planned: Vnd;
  /** `kept` as a share of the income in whole percent. */
  pct: number;
};

export type MonthSummary = {
  income: Vnd;
  spent: Vnd;
  /** Null when no income was entered. */
  savings: MonthSavings | null;
  spentFromFunds: Vnd;
  /** Envelopes and funds with spending, largest first. */
  spending: SpendingItem[];
  /** Regular envelopes that spent more than planned, largest excess first. */
  overBudget: OverBudgetItem[];
  /** Funds that were used in the month or hold a balance, in display order. */
  funds: FundResult[];
};

/**
 * How a month went: where the money went, what went over budget and what was kept.
 *
 * @example income 10,000,000, regular budgets 6,000,000, spent 5,500,000 → kept 4,500,000 of 4,000,000
 */
export function summarizeMonth(
  { income, lines }: Pick<MonthOverview, "income" | "lines">,
  envelopes: readonly Envelope[],
): MonthSummary {
  const lineById = new Map(lines.map((line) => [line.envelopeId, line]));
  const rows = envelopes.flatMap((envelope) => {
    const line = lineById.get(envelope.id);
    return line ? [{ envelope, line }] : [];
  });
  const regular = rows.filter((row) => !row.envelope.isFund);
  const funds = rows.filter((row) => row.envelope.isFund);

  const spent = sumVnd(rows.map((row) => row.line.spent));
  const kept = subVnd(income, spent);
  const pct = percentOfTotal(kept, income);

  return {
    income,
    spent,
    savings:
      pct === null
        ? null
        : { kept, planned: subVnd(income, sumVnd(regular.map((row) => row.line.assigned))), pct },
    spentFromFunds: sumVnd(funds.map((row) => row.line.spent)),
    spending: rows
      .filter((row) => row.line.spent > 0)
      .map(({ envelope, line }) => ({
        envelope,
        spent: line.spent,
        share: percentOfTotal(line.spent, spent) ?? 0,
      }))
      .toSorted((a, b) => b.spent - a.spent),
    overBudget: regular
      .map(({ envelope, line }) => {
        const planned = addVnd(line.assigned, minVnd(line.moved, ZERO_VND));
        return { envelope, planned, spent: line.spent, over: subVnd(line.spent, planned) };
      })
      .filter((item) => item.over > 0)
      .toSorted((a, b) => b.over - a.over),
    funds: funds
      .map(({ envelope, line }) => ({
        envelope,
        assigned: line.assigned,
        spent: line.spent,
        moved: line.moved,
        balance: fundBalance(line.available, line.planned).saved,
        planned: line.planned,
      }))
      .filter(
        (f) =>
          f.assigned !== 0 || f.spent !== 0 || f.moved !== 0 || f.balance !== 0 || f.planned !== 0,
      ),
  };
}
