import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { BackHeader } from "@/components/shared/back-header";
import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { Meter } from "@/components/shared/meter";
import { MonthNav } from "@/components/shared/month-nav";
import {
  type Envelope,
  formatVnd,
  type LargeExpense,
  type MonthKey,
  type MonthSummary,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

import { ShareSummaryButton } from "./share-summary-button";
import {
  budgetVerdict,
  expenseText,
  fundText,
  keptLabel,
  type NoteInput,
  savingsVerdict,
  signedVnd,
  summaryNotes,
} from "./summary-text";

export type SummaryScreenProps = NoteInput & {
  month: MonthKey;
  /** Null when the month has no budget or has not started. */
  summary: MonthSummary | null;
  largest: LargeExpense[];
  envelopes: Envelope[];
};

export function SummaryScreen({
  month,
  summary,
  largest,
  envelopes,
  ...noteInput
}: SummaryScreenProps): ReactElement {
  const header = (
    <div>
      <BackHeader title="Tổng kết tháng" href="/more" />
      <MonthNav month={month} path="/summary" titleAs="p" />
    </div>
  );
  if (summary === null) {
    return (
      <div className="flex flex-col gap-5 px-4 py-4">
        {header}
        <p className="py-10 text-center text-sm text-muted-foreground">
          {month > noteInput.today
            ? "Tháng này chưa bắt đầu."
            : "Tháng này chưa có ngân sách nên chưa có gì để tổng kết."}
        </p>
      </div>
    );
  }

  const nameById = new Map(envelopes.map((envelope) => [envelope.id, envelope.name]));
  const expenses = largest.map((expense) => ({
    id: expense.id,
    amount: expense.amount,
    ...expenseText(expense, nameById.get(expense.envelopeId ?? "") ?? ""),
  }));
  const { savings } = summary;
  const { status } = noteInput;
  const verdicts = [budgetVerdict(summary, status), savingsVerdict(summary, status)].filter(
    (verdict) => verdict !== null,
  );
  const notes = summaryNotes(summary, noteInput);

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      {header}

      <section aria-label="Kết quả" className="flex flex-col gap-3">
        <div className="rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">{keptLabel(status)}</p>
          <p
            className={cn(
              "text-2xl font-semibold tabular-nums",
              savings !== null && savings.kept < 0 && "text-destructive",
            )}
          >
            {savings === null ? "–" : formatVnd(savings.kept)}
          </p>
          {savings === null ? null : (
            <p className="text-sm text-muted-foreground tabular-nums">
              {savings.pct}% thu nhập · Dự tính {formatVnd(savings.planned)}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t pt-3">
            {[
              { label: "Thu nhập", value: summary.income },
              { label: "Đã chi", value: summary.spent },
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{formatVnd(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {verdicts.map(({ isGood, text }) => (
            <li key={text} className="flex items-start gap-2">
              {isGood ? (
                <CircleCheck aria-hidden className="size-5 shrink-0 text-emerald-600" />
              ) : (
                <CircleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
              )}
              {text}
            </li>
          ))}
        </ul>
        {notes.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <ShareSummaryButton
        month={month}
        status={status}
        summary={summary}
        expenses={expenses}
        notes={notes}
      />

      <Section title="Tiền đi đâu">
        {summary.spending.length === 0 ? (
          <li className="p-3 text-sm text-muted-foreground">Chưa có khoản chi nào.</li>
        ) : (
          summary.spending.map(({ envelope, spent, share }) => (
            <li key={envelope.id} className="flex flex-col gap-2 p-3">
              <div className="flex items-center gap-2">
                <EnvelopeIcon name={envelope.icon} className="size-5 shrink-0" />
                <span className="min-w-0 truncate font-medium">{envelope.name}</span>
                <span className="ml-auto shrink-0 font-semibold tabular-nums">
                  {formatVnd(spent)}
                </span>
                <span className="w-9 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                  {share}%
                </span>
              </div>
              <Meter percent={share} label={`Phần chi cho ${envelope.name}`} />
            </li>
          ))
        )}
      </Section>

      {summary.overBudget.length > 0 ? (
        <Section title="Vượt ngân sách">
          {summary.overBudget.map(({ envelope, planned, spent, over }) => (
            <Row
              key={envelope.id}
              title={envelope.name}
              detail={`Chi ${formatVnd(spent)} / ${formatVnd(planned)}`}
              amount={signedVnd(over)}
              isBad
            />
          ))}
        </Section>
      ) : null}

      {expenses.length > 0 ? (
        <Section title="Khoản chi lớn nhất">
          {expenses.map(({ id, title, detail, amount }) => (
            <Row key={id} title={title} detail={detail} amount={formatVnd(amount)} />
          ))}
        </Section>
      ) : null}

      {summary.funds.length > 0 ? (
        <Section title="Số dư quỹ">
          {summary.funds.map((fund) => (
            <Row
              key={fund.envelope.id}
              title={fund.envelope.name}
              detail={fundText(fund, status)}
              amount={formatVnd(fund.balance)}
              isBad={fund.balance < 0}
            />
          ))}
        </Section>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="divide-y rounded-xl border">{children}</ul>
    </section>
  );
}

type RowProps = { title: string; detail: string; amount: string; isBad?: boolean };

function Row({ title, detail, amount, isBad = false }: RowProps): ReactElement {
  return (
    <li className="flex items-center justify-between gap-3 p-3">
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground tabular-nums">{detail}</span>
      </span>
      <span className={cn("shrink-0 font-semibold tabular-nums", isBad && "text-destructive")}>
        {amount}
      </span>
    </li>
  );
}
