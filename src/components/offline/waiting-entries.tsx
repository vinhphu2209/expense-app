"use client";

import { CloudOff, Trash } from "lucide-react";
import { type ReactElement, useState } from "react";
import { toast } from "sonner";

import { errorMessage } from "@/components/shared/error-message";
import {
  formatVietnameseDay,
  transactionDayOf,
} from "@/components/transactions/transactions-logic";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsSyncing, useOfflineEntries } from "@/hooks/use-offline-entries";
import { type Envelope, type ErrorCode, formatVnd } from "@/lib/domain";
import {
  payloadAmount,
  type QueuedEntry,
  type QueuePayload,
  removeEntry,
  syncEntries,
} from "@/lib/offline/queue";

import { type EntryActions, sendWith, showSent } from "./offline-sync";

export type WaitingEntriesProps = EntryActions & {
  userId: string;
  envelopes: readonly Envelope[];
};

/** Entries that are still on the phone, for the corner of a `relative` box. Nothing when all are sent. */
export function WaitingEntries({
  userId,
  envelopes,
  onSave,
  onSaveSplit,
}: WaitingEntriesProps): ReactElement | null {
  const { entries, unreadable } = useOfflineEntries(userId);
  const count = entries.length + unreadable;
  const isSending = useIsSyncing();
  const [isOpen, setIsOpen] = useState(false);
  const [deleting, setDeleting] = useState<QueuedEntry | null>(null);

  if (count === 0) return null;

  async function sendNow(): Promise<void> {
    const { sent, refused, needsLogin } = await syncEntries(
      userId,
      sendWith({ onSave, onSaveSplit }, userId),
      { withRefused: true },
    );
    showSent(sent);
    if (needsLogin) toast.error(errorMessage("unauthenticated"));
    else if (refused > 0) toast.error(`${refused} khoản chưa lưu được, bạn xem lý do nhé.`);
    else if (sent === 0) toast.error("Chưa gửi được, bạn kiểm tra mạng rồi thử lại nhé.");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
        }}
        aria-label={`${count} khoản đang chờ gửi`}
        // In a corner, so that Save stays in reach; the area to tap is 44px high.
        className="absolute top-2 left-2 flex h-7 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 text-xs text-amber-900 after:absolute after:-inset-2"
      >
        <CloudOff aria-hidden className="size-3.5 shrink-0" />
        {count} chờ gửi
      </button>

      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Đang chờ gửi</DrawerTitle>
            <DrawerDescription>
              Các khoản này mới nằm trên máy, app tự gửi khi mở lên và có mạng.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pb-8">
            <ul className="divide-y rounded-xl border empty:hidden">
              {entries.map((entry) => (
                <li key={entry.id} className="flex min-h-14 items-center gap-3 p-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {formatVnd(payloadAmount(entry.payload))} ·{" "}
                      {titleOf(entry.payload, envelopes)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {detailsOf(entry.payload)}
                    </span>
                    {entry.error ? (
                      <span className="block text-xs text-destructive">
                        {refusalMessage(entry.error)}
                      </span>
                    ) : null}
                  </span>
                  <Button
                    variant="outline"
                    className="size-11 text-destructive"
                    aria-label="Xóa khoản này"
                    disabled={isSending}
                    onClick={() => {
                      setDeleting(entry);
                    }}
                  >
                    <Trash aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            {unreadable > 0 ? (
              <p className="text-sm text-destructive">
                {unreadable} khoản app không đọc được. Chúng vẫn nằm trên máy: bạn đóng hẳn app rồi
                mở lại để cập nhật nhé.
              </p>
            ) : null}
            <Button className="h-12 text-base" disabled={isSending} onClick={() => void sendNow()}>
              {isSending ? "Đang gửi…" : "Gửi ngay"}
            </Button>
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa khoản chưa gửi này?</AlertDialogTitle>
            <AlertDialogDescription>
              Khoản này sẽ mất khỏi máy. Có thể nó đã được lưu rồi mà app chưa nhận được trả lời,
              nên bạn xem trong Giao dịch trước khi nhập lại nhé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Hủy</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isSending}
              className="h-11"
              onClick={() => {
                if (deleting) removeEntry(userId, deleting.id);
                setDeleting(null);
              }}
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function refusalMessage(code: ErrorCode): string {
  return code === "already_saved"
    ? "Đã có trong Giao dịch nhưng thông tin khác. Bạn xem lại bên đó, rồi xóa khoản này."
    : errorMessage(code);
}

function titleOf(payload: QueuePayload, envelopes: readonly Envelope[]): string {
  if (payload.kind === "split") return `Tách ${payload.input.parts.length} danh mục`;
  const { fields } = payload.input;
  if (fields.type === "income") return "Thu nhập";
  if (fields.type === "transfer") return "Chuyển khoản";
  return envelopes.find((envelope) => envelope.id === fields.envelopeId)?.name ?? "Chi tiêu";
}

function detailsOf(payload: QueuePayload): string {
  const { occurredAt, note } = payload.kind === "split" ? payload.input : payload.input.fields;
  const day = formatVietnameseDay(transactionDayOf(occurredAt));
  return note ? `${day} · ${note}` : day;
}
