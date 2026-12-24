"use client";

import { Delete } from "lucide-react";
import type { ReactElement } from "react";

export type NumericKeypadProps = {
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onTripleZero: () => void;
  onBackspace: () => void;
};

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

const KEY_CLASS =
  "flex min-h-12 items-center justify-center rounded-xl bg-secondary/75 text-xl font-medium text-foreground tabular-nums transition-colors outline-none select-none touch-manipulation hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-secondary disabled:pointer-events-none disabled:opacity-50";

export function NumericKeypad({
  disabled = false,
  onDigit,
  onTripleZero,
  onBackspace,
}: NumericKeypadProps): ReactElement {
  return (
    <div role="group" aria-label="Bàn phím số" className="grid grid-cols-3 gap-2">
      {DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          onClick={() => onDigit(digit)}
          className={KEY_CLASS}
        >
          {digit}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled}
        onClick={onTripleZero}
        aria-label="Thêm ba số không"
        className={KEY_CLASS}
      >
        000
      </button>
      <button type="button" disabled={disabled} onClick={() => onDigit("0")} className={KEY_CLASS}>
        0
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Xóa một chữ số"
        className={KEY_CLASS}
      >
        <Delete className="size-5" aria-hidden />
      </button>
    </div>
  );
}
