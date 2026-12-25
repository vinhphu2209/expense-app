import {
  minVnd,
  type OverspendPart,
  OverspendPartSchema,
  positiveVnd,
  subVnd,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";

export type PartKind = OverspendPart["kind"];

/** One way to cover, while the user is still filling it in. */
export type PartRow = {
  key: string;
  kind: PartKind;
  /** For `fund` and `loan`. */
  fundId: string;
  /** Whose budget pays: the installments of a `loan`, or the whole amount of a `budget`. */
  envelopeId: string;
  amount: Vnd | null;
  /** For `loan`. */
  monthly: Vnd | null;
};

export type Limits = {
  /** Balance of every fund at the end of the month. */
  balances: ReadonlyMap<string, Vnd>;
  /** What every envelope gets next month, after running installments. */
  budgets: ReadonlyMap<string, Vnd>;
};

export function rowOf(part: OverspendPart, key: string): PartRow {
  return {
    key,
    kind: part.kind,
    fundId: "fundId" in part ? part.fundId : "",
    envelopeId: part.kind === "loan" ? part.payerId : part.kind === "budget" ? part.envelopeId : "",
    amount: part.amount,
    monthly: part.kind === "loan" ? part.monthly : null,
  };
}

/** Null while something is missing or not allowed. */
export function partOf(row: PartRow): OverspendPart | null {
  const { kind, fundId, envelopeId, amount, monthly } = row;
  const parsed = OverspendPartSchema.safeParse({
    kind,
    amount,
    ...((kind === "fund" || kind === "loan") && { fundId }),
    ...(kind === "loan" && { payerId: envelopeId, monthly }),
    ...(kind === "budget" && { envelopeId }),
  });
  return parsed.success ? parsed.data : null;
}

/** What the rows do not cover yet; negative when they cover too much. */
export function leftToCover(missing: Vnd, rows: readonly PartRow[]): Vnd {
  return subVnd(missing, sumVnd(rows.map((row) => row.amount ?? ZERO_VND)));
}

/** The most this row can give next to the other rows; null when there is no limit. */
export function limitOf(row: PartRow, rows: readonly PartRow[], limits: Limits): Vnd | null {
  const others = rows.filter((other) => other.key !== row.key);
  if (row.kind === "next_month") return null;
  if (row.kind === "budget") {
    const taken = others
      .filter((other) => other.envelopeId === row.envelopeId)
      .map((other) => {
        const amount = other.amount ?? ZERO_VND;
        // A loan takes one installment from next month's budget.
        return other.kind === "loan" ? minVnd(amount, other.monthly ?? ZERO_VND) : amount;
      });
    const budget = limits.budgets.get(row.envelopeId) ?? ZERO_VND;
    return positiveVnd(subVnd(budget, sumVnd(taken)));
  }
  const taken = others
    .filter((other) => other.fundId === row.fundId)
    .map((other) => other.amount ?? ZERO_VND);
  const balance = limits.balances.get(row.fundId) ?? ZERO_VND;
  return positiveVnd(subVnd(balance, sumVnd(taken)));
}

/** What the row has to give to cover everything, as far as its limit allows; null for nothing. */
export function fillUp(
  row: PartRow,
  rows: readonly PartRow[],
  missing: Vnd,
  limits: Limits,
): Vnd | null {
  const others = rows.filter((other) => other.key !== row.key);
  const rest = positiveVnd(leftToCover(missing, others));
  const limit = limitOf(row, rows, limits);
  const amount = limit === null ? rest : minVnd(rest, limit);
  return amount > 0 ? amount : null;
}

/** Every row is complete and within its limit. */
export function areRowsValid(rows: readonly PartRow[], limits: Limits): boolean {
  return rows.every((row) => {
    const part = partOf(row);
    const limit = limitOf(row, rows, limits);
    return part !== null && (limit === null || part.amount <= limit);
  });
}
