"use client";

import { type ReactElement, useId, useState } from "react";

import { SelectField } from "@/components/bills/select-field";
import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelectOption } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import {
  type Account,
  type ActionResult,
  type Envelope,
  type QuickTemplate,
  QuickTemplateSchema,
  type SaveTemplateInput,
  type Vnd,
} from "@/lib/domain";

export type TemplateFormProps = {
  /** Null for a new template. */
  template: QuickTemplate | null;
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  onSave: (input: SaveTemplateInput) => Promise<ActionResult>;
  onDelete: (id: string) => Promise<ActionResult>;
  onDone: () => void;
};

export function TemplateForm({
  template,
  accounts,
  envelopes,
  onSave,
  onDelete,
  onDone,
}: TemplateFormProps): ReactElement {
  const formId = useId();
  const { isPending, run } = useAction();
  // Stays the same while the form is open: saving again after a lost answer changes the same one.
  const [id] = useState(() => template?.id ?? crypto.randomUUID());
  const [label, setLabel] = useState(template?.label ?? "");
  const [amount, setAmount] = useState<Vnd | null>(template?.amount ?? null);
  // An archived envelope or account is not in the lists: the user picks another one.
  const [envelopeId, setEnvelopeId] = useState(
    envelopes.some((envelope) => envelope.id === template?.envelopeId)
      ? (template?.envelopeId ?? "")
      : "",
  );
  const [accountId, setAccountId] = useState(
    (template ? accounts.find((account) => account.id === template.accountId) : accounts[0])?.id ??
      "",
  );
  const parsed = QuickTemplateSchema.safeParse({ id, label, amount, envelopeId, accountId });

  return (
    <form
      className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) run(() => onSave(parsed.data), "Đã lưu mẫu", onDone);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-label`}>Tên</Label>
        <Input
          id={`${formId}-label`}
          className="h-11 text-base"
          maxLength={30}
          placeholder="Ví dụ: Cà phê"
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-amount`}>Số tiền</Label>
        <AmountInput
          id={`${formId}-amount`}
          placeholder="Để trống nếu mỗi lần một khác"
          value={amount}
          onChange={(value) => {
            setAmount(value === 0 ? null : value);
          }}
        />
      </div>
      <SelectField label="Danh mục" value={envelopeId} onChange={setEnvelopeId}>
        <NativeSelectOption value="" disabled>
          Chọn danh mục
        </NativeSelectOption>
        {envelopes.map((envelope) => (
          <NativeSelectOption key={envelope.id} value={envelope.id}>
            {envelope.name}
          </NativeSelectOption>
        ))}
      </SelectField>
      <SelectField label="Trả từ" value={accountId} onChange={setAccountId}>
        <NativeSelectOption value="" disabled>
          Chọn tài khoản
        </NativeSelectOption>
        {accounts.map((account) => (
          <NativeSelectOption key={account.id} value={account.id}>
            {account.name}
          </NativeSelectOption>
        ))}
      </SelectField>
      <Button type="submit" className="h-12 text-base" disabled={isPending || !parsed.success}>
        {isPending ? "Đang lưu…" : "Lưu"}
      </Button>
      {template ? (
        <Button
          type="button"
          variant="outline"
          className="h-12 text-base text-destructive"
          disabled={isPending}
          onClick={() => {
            run(() => onDelete(template.id), "Đã xóa mẫu", onDone);
          }}
        >
          Xóa mẫu
        </Button>
      ) : null}
    </form>
  );
}
