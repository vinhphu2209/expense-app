"use client";

import { Plus, X } from "lucide-react";
import { type ReactElement, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  type Envelope,
  formatVnd,
  MAX_SPLIT_PARTS,
  negateVnd,
  splitBill,
  type SplitPart,
  splitRemainder,
  type Vnd,
} from "@/lib/domain";

export type SplitDrawerProps = {
  open: boolean;
  total: Vnd;
  envelopes: readonly Envelope[];
  firstEnvelopeId: string | null;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (parts: SplitPart[]) => void;
};

export function SplitDrawer({
  open,
  total,
  onOpenChange,
  ...form
}: SplitDrawerProps): ReactElement {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent className="pb-safe">
        <DrawerHeader>
          <DrawerTitle>Tách hóa đơn {formatVnd(total)}</DrawerTitle>
          <DrawerDescription>
            Danh mục đầu tiên nhận phần còn lại. Mỗi phần lưu thành một khoản chi riêng.
          </DrawerDescription>
        </DrawerHeader>
        <SplitForm total={total} {...form} />
      </DrawerContent>
    </Drawer>
  );
}

type OtherPart = { key: number; envelopeId: string; amount: Vnd | null };

function SplitForm({
  total,
  envelopes,
  firstEnvelopeId,
  isSaving,
  onSave,
}: Omit<SplitDrawerProps, "open" | "onOpenChange">): ReactElement {
  const [first, setFirst] = useState(firstEnvelopeId ?? "");
  const [others, setOthers] = useState<OtherPart[]>([{ key: 0, envelopeId: "", amount: null }]);
  const [nextKey, setNextKey] = useState(1);
  const remainder = splitRemainder(total, others);
  const parts = splitBill(total, first, others);
  const used = new Set([first, ...others.map((part) => part.envelopeId)]);

  function change(key: number, values: Partial<OtherPart>): void {
    setOthers((current) =>
      current.map((part) => (part.key === key ? { ...part, ...values } : part)),
    );
  }

  function options(selected: string): ReactElement[] {
    return envelopes
      .filter(({ id }) => id === selected || !used.has(id))
      .map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ));
  }

  return (
    <form
      className="flex min-h-0 flex-col gap-4 p-4 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (parts && !isSaving) onSave(parts);
      }}
    >
      <fieldset disabled={isSaving} className="contents">
        <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          <li className="flex items-center gap-2">
            <EnvelopeSelect label="Danh mục 1" value={first} onChange={setFirst}>
              {options(first)}
            </EnvelopeSelect>
            <output
              aria-label="Phần còn lại"
              className="w-32 shrink-0 px-2.5 text-right text-base font-medium tabular-nums"
            >
              {formatVnd(remainder)}
            </output>
            <span className="size-11 shrink-0" aria-hidden />
          </li>
          {others.map((part, index) => (
            <li key={part.key} className="flex items-center gap-2">
              <EnvelopeSelect
                label={`Danh mục ${index + 2}`}
                value={part.envelopeId}
                onChange={(envelopeId) => {
                  change(part.key, { envelopeId });
                }}
              >
                {options(part.envelopeId)}
              </EnvelopeSelect>
              <AmountInput
                aria-label={`Số tiền danh mục ${index + 2}`}
                placeholder="0"
                className="w-32 shrink-0"
                value={part.amount}
                onChange={(amount) => {
                  change(part.key, { amount });
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0"
                aria-label={`Bỏ danh mục ${index + 2}`}
                disabled={others.length === 1}
                onClick={() => {
                  setOthers((current) => current.filter(({ key }) => key !== part.key));
                }}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        {others.length + 1 < Math.min(MAX_SPLIT_PARTS, envelopes.length) ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              setOthers((current) => [...current, { key: nextKey, envelopeId: "", amount: null }]);
              setNextKey(nextKey + 1);
            }}
          >
            <Plus aria-hidden />
            Thêm danh mục
          </Button>
        ) : null}
      </fieldset>
      {remainder <= 0 ? (
        <p role="alert" className="text-sm text-destructive">
          {remainder < 0
            ? `Các phần nhiều hơn hóa đơn ${formatVnd(negateVnd(remainder))}`
            : "Danh mục đầu tiên không còn đồng nào"}
        </p>
      ) : null}
      <Button type="submit" className="h-12 text-base" disabled={parts === null || isSaving}>
        {isSaving ? "Đang lưu…" : parts ? `Lưu ${parts.length} khoản chi` : "Lưu"}
      </Button>
    </form>
  );
}

function EnvelopeSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactElement[];
}): ReactElement {
  return (
    <NativeSelect
      aria-label={label}
      className="min-w-0 flex-1 [&>select]:h-11 [&>select]:text-base"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      <NativeSelectOption value="" disabled>
        Chọn danh mục
      </NativeSelectOption>
      {children}
    </NativeSelect>
  );
}
