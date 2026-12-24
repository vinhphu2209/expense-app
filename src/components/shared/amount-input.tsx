"use client";

import { type ReactElement, useLayoutEffect, useRef } from "react";

import { Input } from "@/components/ui/input";
import { formatVnd, toVnd, type Vnd } from "@/lib/domain";
import { cn } from "@/lib/utils";

import { caretPosition, digitsAfterCaret, selectAllOnFocus } from "./input-caret";

export type AmountInputProps = {
  id?: string;
  value: Vnd | null;
  onChange: (value: Vnd | null) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
};

const MAX_DIGITS = 12;

/** Amount field that groups thousands while typing. Empty means null. */
export function AmountInput({
  value,
  onChange,
  className,
  ...props
}: AmountInputProps): ReactElement {
  const input = useRef<HTMLInputElement>(null);
  const digitsToKeepAfterCaret = useRef<number | null>(null);
  const text = value === null ? "" : formatVnd(value).replace("đ", "");

  // Adding a thousands separator would move the caret to the end, so the next digit would land in
  // the wrong place and change the amount.
  useLayoutEffect(() => {
    if (digitsToKeepAfterCaret.current === null) return;
    const position = caretPosition(text, digitsToKeepAfterCaret.current);
    input.current?.setSelectionRange(position, position);
    digitsToKeepAfterCaret.current = null;
  }, [text]);

  return (
    <Input
      {...props}
      ref={input}
      inputMode="numeric"
      autoComplete="off"
      className={cn("h-11 text-right text-base tabular-nums", className)}
      value={text}
      onFocus={selectAllOnFocus}
      onChange={(event) => {
        const { value: typed, selectionStart } = event.target;
        const digits = typed.replace(/\D/g, "").slice(0, MAX_DIGITS);
        digitsToKeepAfterCaret.current = digitsAfterCaret(typed, selectionStart ?? typed.length);
        onChange(digits === "" ? null : toVnd(Number(digits)));
      }}
    />
  );
}
