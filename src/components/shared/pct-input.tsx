"use client";

import { type ReactElement, useEffect, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { PctSchema } from "@/lib/domain";
import { cn } from "@/lib/utils";

import { selectAllOnFocus } from "./input-caret";

export type PctInputProps = {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  "aria-label": string;
};

/** Percentage field from 0 to 100 with up to two decimals; accepts a comma or a dot. */
export function PctInput({ value, onChange, className, ...props }: PctInputProps): ReactElement {
  const [text, setText] = useState(value === 0 ? "" : String(value).replace(".", ","));
  const parse = (input: string) => PctSchema.safeParse(Number(input.replace(",", ".") || "0"));
  const isValid = parse(text).success;

  // The form keeps the last valid value, so it must not be saved while this text is invalid.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.setCustomValidity(
      isValid ? "" : "Nhập số từ 0 đến 100, nhiều nhất hai chữ số sau dấu phẩy.",
    );
  }, [isValid]);

  return (
    <Input
      {...props}
      ref={input}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      className={cn("h-11 text-right text-base tabular-nums", className)}
      aria-invalid={!isValid}
      value={text}
      onFocus={selectAllOnFocus}
      onChange={(event) => {
        const next = event.target.value.replace(/[^\d.,]/g, "").slice(0, 6);
        setText(next);
        const parsed = parse(next);
        if (parsed.success) onChange(parsed.data);
      }}
    />
  );
}
