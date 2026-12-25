"use client";

import { Pencil, Plus } from "lucide-react";
import { type ReactElement, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { formatVnd, MAX_TEMPLATES, type QuickTemplate } from "@/lib/domain";

import { TemplateForm, type TemplateFormProps } from "./template-form";

export type TemplateListProps = Pick<
  TemplateFormProps,
  "accounts" | "envelopes" | "onSave" | "onDelete"
> & {
  templates: readonly QuickTemplate[];
};

export function TemplateList({ templates, ...form }: TemplateListProps): ReactElement {
  const [editing, setEditing] = useState<QuickTemplate | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A new key per opening, so that the form never keeps what was typed for another template.
  const [openCount, setOpenCount] = useState(0);
  const nameById = new Map(form.envelopes.map((envelope) => [envelope.id, envelope.name]));

  function describe(template: QuickTemplate): string {
    const envelopeName = nameById.get(template.envelopeId);
    if (!envelopeName) return "Danh mục đã lưu trữ, cần chọn lại";
    if (!form.accounts.some((account) => account.id === template.accountId)) {
      return "Tài khoản đã lưu trữ, cần chọn lại";
    }
    return template.amount === null
      ? envelopeName
      : `${envelopeName} · ${formatVnd(template.amount)}`;
  }

  function open(template: QuickTemplate | null): void {
    setEditing(template);
    setOpenCount((count) => count + 1);
    setIsOpen(true);
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">Mẫu nhập nhanh</h2>
      {templates.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Thêm các khoản hay chi như cà phê, gửi xe. Mẫu hiện ở màn hình Nhập, chạm một lần là điền
          sẵn, bạn chỉ cần bấm Lưu.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {templates.map((template) => (
            <li key={template.id}>
              <button
                type="button"
                className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-left active:bg-muted"
                onClick={() => {
                  open(template);
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{template.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {describe(template)}
                  </span>
                </span>
                <Pencil aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {templates.length < MAX_TEMPLATES ? (
        <Button
          variant="outline"
          className="h-12 text-base"
          onClick={() => {
            open(null);
          }}
        >
          <Plus aria-hidden />
          Thêm mẫu
        </Button>
      ) : null}
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{editing ? "Sửa mẫu" : "Mẫu mới"}</DrawerTitle>
            <DrawerDescription>Tên mẫu cũng là ghi chú của khoản chi.</DrawerDescription>
          </DrawerHeader>
          <TemplateForm
            key={openCount}
            template={editing}
            onDone={() => {
              setIsOpen(false);
            }}
            {...form}
          />
        </DrawerContent>
      </Drawer>
    </section>
  );
}
