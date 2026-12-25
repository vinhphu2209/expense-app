"use client";

import type { ReactElement } from "react";

import { formatVnd, type QuickTemplate } from "@/lib/domain";

export type TemplateStripProps = {
  templates: readonly QuickTemplate[];
  disabled: boolean;
  onSelect: (template: QuickTemplate) => void;
};

/** One row that scrolls sideways, so that the Save button stays on screen. */
export function TemplateStrip({ templates, disabled, onSelect }: TemplateStripProps): ReactElement {
  return (
    <div
      role="group"
      aria-label="Mẫu nhập nhanh"
      className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4"
    >
      {templates.map((template) => (
        <button
          key={template.id}
          type="button"
          disabled={disabled}
          onClick={() => {
            onSelect(template);
          }}
          className="inline-flex min-h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-xl bg-muted px-3 text-sm outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted/60 disabled:opacity-50"
        >
          <span className="font-medium">{template.label}</span>
          {template.amount === null ? null : (
            <span className="text-muted-foreground tabular-nums">{formatVnd(template.amount)}</span>
          )}
        </button>
      ))}
    </div>
  );
}
