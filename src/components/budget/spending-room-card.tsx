import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";

import { formatVnd } from "@/lib/domain";

import { type SpendingRoomInput, spendingRoomText } from "./spending-room-text";

export type SpendingRoomCardProps = SpendingRoomInput;

/** What can still be spent, or what the overspending leaves for the funds. Never a negative amount. */
export function SpendingRoomCard(props: SpendingRoomCardProps): ReactElement {
  const { label, value, details } = spendingRoomText(props);
  return (
    <div className="rounded-xl border p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {props.room.kind === "left" ? null : (
          <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
        )}
        {label}
      </p>
      <p className="text-2xl font-semibold tabular-nums">{formatVnd(value)}</p>
      {details.map((detail) => (
        <p key={detail} className="mt-1 text-sm text-muted-foreground tabular-nums">
          {detail}
        </p>
      ))}
    </div>
  );
}
