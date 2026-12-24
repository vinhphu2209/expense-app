"use client";

import { type ReactElement, useId } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

import { formatShortDay, previousCalendarDay } from "./quick-add-logic";

export type DatePickerDrawerProps = {
  open: boolean;
  todayDay: string;
  selectedDate: string | null;
  onOpenChange: (open: boolean) => void;
  onSelect: (date: string | null) => void;
};

export function DatePickerDrawer({
  open,
  todayDay,
  selectedDate,
  onOpenChange,
  onSelect,
}: DatePickerDrawerProps): ReactElement {
  const inputId = useId();
  const yesterdayDay = previousCalendarDay(todayDay);
  const isToday = selectedDate === null || selectedDate === todayDay;
  const isYesterday = selectedDate === yesterdayDay;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent className="pb-safe">
        <DrawerHeader>
          <DrawerTitle>Ngày giao dịch</DrawerTitle>
          <DrawerDescription>Mặc định là hôm nay, bạn có thể chọn ngày trước đó</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 px-4 pt-4 pb-5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={isToday}
              onClick={() => {
                onSelect(null);
                onOpenChange(false);
              }}
              className={cn(
                "flex min-h-12 touch-manipulation flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                isToday
                  ? "border-primary bg-primary font-medium text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted/60",
              )}
            >
              <span>Hôm nay</span>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  isToday ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {formatShortDay(todayDay)}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={isYesterday}
              onClick={() => {
                onSelect(yesterdayDay);
                onOpenChange(false);
              }}
              className={cn(
                "flex min-h-12 touch-manipulation flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                isYesterday
                  ? "border-primary bg-primary font-medium text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted/60",
              )}
            >
              <span>Hôm qua</span>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  isYesterday ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {formatShortDay(yesterdayDay)}
              </span>
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={inputId}>Chọn ngày khác</Label>
            <Input
              id={inputId}
              type="date"
              value={selectedDate ?? todayDay}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "" || value === todayDay) {
                  onSelect(null);
                } else {
                  onSelect(value);
                }
              }}
              className="h-11 text-base md:text-base"
            />
          </div>
        </div>
        <DrawerFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-11 w-full rounded-xl"
          >
            Xong
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
