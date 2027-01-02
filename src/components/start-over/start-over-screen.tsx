"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactElement, type ReactNode, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { BackHeader } from "@/components/shared/back-header";
import { monthLabel } from "@/components/shared/month-label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import {
  type Account,
  type ActionResult,
  type Envelope,
  formatVnd,
  type MonthKey,
  negateVnd,
  positiveVnd,
  startOverIncome,
  type StartOverInput,
  sumVnd,
  type Vnd,
  ZERO_VND,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

export type StartOverScreenProps = {
  month: MonthKey;
  accounts: Account[];
  /** `saved` leaves out the planned contribution, and may be below zero. */
  funds: { envelope: Envelope; saved: Vnd }[];
  /** What the month already used of its budget. */
  used: Vnd;
  /** Envelopes still pay back a fund every month. */
  hasRepayments: boolean;
  onStart: (input: StartOverInput) => Promise<ActionResult>;
};

/** Null is a field that the user emptied; it counts as zero. */
type Values = Record<string, Vnd | null | undefined>;

export function StartOverScreen({
  month,
  accounts,
  funds,
  used,
  hasRepayments,
  onStart,
}: StartOverScreenProps): ReactElement {
  const router = useRouter();
  const { isPending, run } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);
  // Only what the user typed: the rest follows the app when its numbers change.
  const [typed, setTyped] = useState<Values>({});
  const [incoming, setIncoming] = useState<Vnd | null>(null);
  // Undefined until the user types it: then all of the debt is paid this month.
  const [typedDebtNow, setTypedDebtNow] = useState<Vnd | null | undefined>(undefined);

  // What the app knows comes first; something below zero starts empty.
  const valueOf = (id: string, known: Vnd): Vnd | null => {
    const value = typed[id];
    return value === undefined ? (positiveVnd(known) === 0 ? null : known) : value;
  };
  const totalOf = (items: readonly { amount: Vnd }[]) => sumVnd(items.map((item) => item.amount));
  const toRow = (id: string, name: string, before: Vnd, known: Vnd) => {
    const value = valueOf(id, known);
    return { id, name, value, before, amount: value ?? ZERO_VND };
  };
  const assets = accounts
    .filter((account) => account.type === "asset")
    .map(({ id, name, balance }) => toRow(id, name, balance, balance));
  const debts = accounts
    .filter((account) => account.type === "liability")
    .map(({ id, name, balance }) => toRow(id, name, balance, negateVnd(balance)));
  const fundRows = funds.map(({ envelope, saved }) =>
    toRow(envelope.id, envelope.name, saved, saved),
  );
  const toInput = (rows: typeof assets) =>
    rows.map(({ id, before, amount }) => ({ id, before, amount }));
  const input = {
    assets: toInput(assets),
    debts: toInput(debts),
    funds: toInput(fundRows),
    incoming: incoming ?? ZERO_VND,
  };
  const debt = totalOf(input.debts);
  const debtNow = debt === 0 || typedDebtNow === undefined ? debt : (typedDebtNow ?? ZERO_VND);
  const monthName = monthLabel(month).toLowerCase();
  const isTooMuchDebt = debtNow > debt;
  const income = startOverIncome({ ...input, debtNow }, used);

  const field = ({ id, name, value }: (typeof assets)[number]) => (
    <AmountRow
      key={id}
      id={id}
      name={name}
      value={value}
      onChange={(next) => {
        setTyped((current) => ({ ...current, [id]: next }));
      }}
    />
  );

  return (
    <form
      className="flex flex-col gap-6 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsConfirming(true);
      }}
    >
      <BackHeader title="Bắt đầu lại" href="/more" />
      <p className="text-sm text-muted-foreground">
        Nhập số tiền bạn đang có và đang nợ ngay lúc này. App tính ra số tiền để chia ngân sách{" "}
        {monthName}. Giao dịch cũ vẫn giữ nguyên.
      </p>

      <Section id="assets" title="Tiền đang có">
        {assets.map(field)}
        <AmountRow
          id="incoming"
          name="Thu nhập sắp nhận"
          note={`Trong ${monthName}, chưa về tài khoản`}
          value={incoming}
          onChange={setIncoming}
        />
      </Section>

      {debts.length > 0 ? (
        <Section
          id="debts"
          title="Đang nợ"
          hint="Phần nợ để lại thì trừ vào ngân sách các tháng sau. Lịch trả góp và hóa đơn hằng tháng nhập ở Thêm → Hóa đơn và nợ."
        >
          {debts.map(field)}
          {debt > 0 ? (
            <AmountRow
              id="debt-now"
              name={`Trả trong ${monthName}`}
              note={isTooMuchDebt ? `Tối đa ${formatVnd(debt)}` : "Lấy từ tiền đang có"}
              isInvalid={isTooMuchDebt}
              value={typedDebtNow === undefined ? debt : typedDebtNow}
              onChange={setTypedDebtNow}
            />
          ) : null}
        </Section>
      ) : null}

      <Section
        id="funds"
        title="Để riêng trong các quỹ"
        hint="Phần tiền đang có mà bạn muốn để dành cho từng quỹ. Chưa có thì để trống, quỹ sẽ bắt đầu từ 0đ."
      >
        {fundRows.map(field)}
      </Section>
      {hasRepayments ? (
        <p className="text-sm text-muted-foreground">
          Bạn đang trả dần cho quỹ, các tháng sau vẫn bị trừ. Muốn bỏ thì dừng ở{" "}
          <Link href="/cover" className="underline">
            Bù khoản âm
          </Link>{" "}
          trước khi nhập.
        </p>
      ) : null}

      <section aria-label="Kết quả" aria-live="polite" className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">
          {income < 0 ? "Đang thiếu" : `Tiền để chia ${monthName}`}
        </p>
        <p className={cn("text-2xl font-semibold tabular-nums", income < 0 && "text-destructive")}>
          {formatVnd(income < 0 ? negateVnd(income) : income)}
        </p>
        <dl className="mt-3 flex flex-col gap-1 text-sm tabular-nums">
          {[
            {
              label: "Đang có và sắp nhận",
              value: sumVnd([totalOf(input.assets), input.incoming]),
            },
            { label: `Trả nợ trong ${monthName}`, value: negateVnd(debtNow) },
            { label: "Để trong các quỹ", value: negateVnd(totalOf(input.funds)) },
            { label: `Đã dùng trong ${monthName}`, value: used },
          ]
            .filter(({ value }) => value !== 0)
            .map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{formatVnd(value)}</dd>
              </div>
            ))}
        </dl>
        {used !== 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Các khoản đã dùng trong tháng được cộng lại, vì ngân sách tính cho cả tháng.
          </p>
        ) : null}
        {income < 0 ? (
          <p className="mt-2 text-sm">
            Giảm số tiền để trong quỹ hoặc phần nợ trả trong tháng thì mới chia ngân sách được.
          </p>
        ) : null}
      </section>

      <Button
        type="submit"
        className="h-12 text-base"
        disabled={isPending || income < 0 || isTooMuchDebt}
      >
        {isPending ? "Đang lưu…" : "Lưu và chia ngân sách"}
      </Button>

      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bắt đầu lại {monthName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Số dư tài khoản, số dư các quỹ và thu nhập của tháng được thay bằng số bạn vừa nhập.
              Giao dịch và các tháng đã đóng không bị xóa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="h-11"
              onClick={() => {
                setIsConfirming(false);
                run(
                  () => onStart({ ...input, month, debtNow, expectedIncome: income }),
                  "Đã lưu. Giờ bạn chia ngân sách nhé",
                  () => {
                    // Next keeps this page mounted: old amounts must not be saved again later.
                    setTyped({});
                    setIncoming(null);
                    setTypedDebtNow(undefined);
                    router.push(`/budget?month=${month}`);
                  },
                );
              }}
            >
              Bắt đầu lại
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

type SectionProps = { id: string; title: string; hint?: string; children: ReactNode };

function Section({ id, title, hint, children }: SectionProps): ReactElement {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
      <h2 id={`${id}-title`} className="font-medium">
        {title}
      </h2>
      <div className="divide-y rounded-xl border">{children}</div>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </section>
  );
}

type AmountRowProps = {
  id: string;
  name: string;
  note?: string;
  isInvalid?: boolean;
  value: Vnd | null;
  onChange: (value: Vnd | null) => void;
};

function AmountRow({
  id,
  name,
  note,
  isInvalid = false,
  value,
  onChange,
}: AmountRowProps): ReactElement {
  return (
    <div className="flex items-center gap-3 p-3">
      <label htmlFor={`amount-${id}`} className="min-w-0 flex-1 text-sm font-medium">
        {name}
        {note ? (
          <span
            className={cn(
              "block text-xs font-normal",
              isInvalid ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {note}
          </span>
        ) : null}
      </label>
      <AmountInput
        id={`amount-${id}`}
        className="w-36"
        value={value}
        placeholder="0"
        onChange={onChange}
      />
    </div>
  );
}
