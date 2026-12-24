"use client";

import { Check } from "lucide-react";
import type { ReactElement } from "react";

import { EnvelopeIcon } from "@/components/shared/envelope-icon";
import { Badge } from "@/components/ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { Envelope } from "@/lib/domain";
import { cn } from "@/lib/utils";

import { groupEnvelopesByGroup } from "./quick-add-logic";

export type EnvelopePickerDrawerProps = {
  open: boolean;
  envelopes: readonly Envelope[];
  selectedId: string | null;
  onOpenChange: (open: boolean) => void;
  onSelect: (envelopeId: string) => void;
};

export function EnvelopePickerDrawer({
  open,
  envelopes,
  selectedId,
  onOpenChange,
  onSelect,
}: EnvelopePickerDrawerProps): ReactElement {
  const groups = groupEnvelopesByGroup(envelopes);

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent className="pb-safe">
        <DrawerHeader>
          <DrawerTitle>Chọn danh mục</DrawerTitle>
          <DrawerDescription>Tất cả danh mục đang hoạt động theo nhóm</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-5 overflow-y-auto px-4 pt-4 pb-6">
          {groups.map((group) => (
            <section key={group.groupName} className="flex flex-col gap-1.5">
              <h3 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {group.groupName}
              </h3>
              <div className="flex flex-col gap-1">
                {group.envelopes.map((envelope) => {
                  const isSelected = envelope.id === selectedId;
                  return (
                    <button
                      key={envelope.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onSelect(envelope.id);
                        onOpenChange(false);
                      }}
                      className={cn(
                        "flex min-h-11 w-full touch-manipulation items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        isSelected
                          ? "bg-primary/8 font-medium text-foreground"
                          : "text-foreground hover:bg-muted/70",
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                        <EnvelopeIcon name={envelope.icon} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{envelope.name}</span>
                      {envelope.isFund && <Badge variant="secondary">Quỹ</Badge>}
                      {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
