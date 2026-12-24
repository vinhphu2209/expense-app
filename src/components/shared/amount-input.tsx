"use client";

import type { ReactElement } from "react";

import { Input } from "@/components/ui/input";
import { formatVnd, toVnd, type Vnd } from "@/lib/domain";
import { cn } from "@/lib/utils";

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
  return (
    <Input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      className={cn("h-11 text-right text-base tabular-nums", className)}
      value={value === null ? "" : formatVnd(value).replace("đ", "")}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, MAX_DIGITS);
        onChange(digits === "" ? null : toVnd(Number(digits)));
      }}
    />
  );
}
