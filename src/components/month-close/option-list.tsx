"use client";

import { type ReactElement, useId } from "react";

import { cn } from "@/lib/utils";

import type { Option } from "./options";

export type OptionListProps<T> = {
  legend: string;
  options: Option<T>[];
  /** Key of the selected option; null when nothing is chosen yet. */
  value: string | null;
  onChange: (value: T) => void;
};

export function OptionList<T>({
  legend,
  options,
  value,
  onChange,
}: OptionListProps<T>): ReactElement {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.key}
          className={cn(
            "flex min-h-14 items-start gap-3 rounded-xl border p-3",
            option.key === value && "border-foreground bg-muted",
          )}
        >
          <input
            type="radio"
            name={name}
            className="mt-0.5 size-5 shrink-0 accent-foreground"
            checked={option.key === value}
            onChange={() => {
              onChange(option.value);
            }}
          />
          <span>
            <span className="block font-medium">{option.title}</span>
            <span className="text-sm text-muted-foreground">{option.description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
