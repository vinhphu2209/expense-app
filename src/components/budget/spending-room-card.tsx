import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";

import { formatVnd, type SpendingRoom, type Vnd } from "@/lib/domain";

export type SpendingRoomCardProps = { room: SpendingRoom };

/** What can still be spent, or what the overspending leaves for the funds. Never a negative amount. */
export function SpendingRoomCard({ room }: SpendingRoomCardProps): ReactElement {
  const { label, value, detail } = roomText(room);
  return (
    <div className="rounded-xl border p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {room.kind === "left" ? null : (
          <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
        )}
        {label}
      </p>
      <p className="text-2xl font-semibold tabular-nums">{formatVnd(value)}</p>
      {detail === null ? null : (
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">{detail}</p>
      )}
    </div>
  );
}

function roomText(room: SpendingRoom): { label: string; value: Vnd; detail: string | null } {
  const toFunds = formatVnd(room.toFunds);
  switch (room.kind) {
    case "left":
      return {
        label: "Còn được chi",
        value: room.left,
        detail: room.toFunds > 0 ? `Đã chừa ${toFunds} để góp Quỹ.` : null,
      };
    case "funds_short":
      return {
        label: "Còn góp được vào Quỹ",
        value: room.fundsLeft,
        detail: `Dự tính góp ${toFunds}, nhưng chi thường đã lấn ${formatVnd(room.over)}. Khi đóng tháng, bạn chọn cách bù phần này.`,
      };
    case "over":
      if (room.toFunds === 0) {
        return {
          label: "Vượt ngân sách chi thường",
          value: room.over,
          detail: "Khi đóng tháng, bạn chọn cách bù phần này.",
        };
      }
      return room.beyondFunds === 0
        ? {
            label: "Còn góp được vào Quỹ",
            value: room.beyondFunds,
            detail: `Chi thường đã dùng hết ${toFunds} dự tính góp Quỹ. Khi đóng tháng, bạn chọn cách bù phần này.`,
          }
        : {
            label: "Thiếu sau khi dùng hết phần góp Quỹ",
            value: room.beyondFunds,
            detail: `Chi thường vượt ${formatVnd(room.over)}, nhiều hơn ${toFunds} dự tính góp Quỹ. Khi đóng tháng, bạn chọn cách bù phần này.`,
          };
  }
}
