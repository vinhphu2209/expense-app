"use client";

import { type ReactElement, useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { SelectField } from "@/components/bills/select-field";
import { errorMessage } from "@/components/shared/error-message";
import { NativeSelectOption } from "@/components/ui/native-select";
import { type ActionResult, ALERT_PCT_OPTIONS } from "@/lib/domain";

export type AlertSettingProps = {
  pct: number;
  onSave: (pct: number) => Promise<ActionResult>;
};

export function AlertSetting({ pct, onSave }: AlertSettingProps): ReactElement {
  const [value, setValue] = useOptimistic(pct);
  const [, startTransition] = useTransition();
  // A value set elsewhere stays visible even when it is not in the list.
  const options = [...new Set<number>([...ALERT_PCT_OPTIONS, value])].toSorted((a, b) => a - b);

  function save(next: number): void {
    startTransition(async () => {
      setValue(next);
      try {
        const result = await onSave(next);
        if (result.ok) toast.success("Đã lưu mức cảnh báo");
        else toast.error(errorMessage(result.error.code));
      } catch {
        toast.error(errorMessage("unexpected"));
      }
    });
  }

  return (
    <section className="flex flex-col gap-2 rounded-xl border p-4">
      <SelectField
        label="Cảnh báo khi danh mục đã dùng từ"
        value={String(value)}
        onChange={(next) => {
          save(Number(next));
        }}
      >
        {options.map((option) => (
          <NativeSelectOption key={option} value={String(option)}>
            {option}%
          </NativeSelectOption>
        ))}
      </SelectField>
      <p className="text-sm text-muted-foreground">
        Hiện ngay sau khi lưu một khoản chi. Danh mục đã vượt ngân sách thì luôn báo.
      </p>
    </section>
  );
}
