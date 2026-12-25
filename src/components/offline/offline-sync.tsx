"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import { useOfflineEntries } from "@/hooks/use-offline-entries";
import type { ActionResult, CreateTransactionInput, SplitBillInput } from "@/lib/domain";
import { type SendEntry, syncEntries } from "@/lib/offline/queue";

/** iOS has no background sync, so the app tries again while it is open. */
const RETRY_MS = 30_000;

/** The server refuses an entry when somebody else has signed in on this phone meanwhile. */
export type EntryActions = {
  onSave: (input: CreateTransactionInput, userId: string) => Promise<ActionResult<unknown>>;
  onSaveSplit: (input: SplitBillInput, userId: string) => Promise<ActionResult<unknown>>;
};

export function sendWith({ onSave, onSaveSplit }: EntryActions, userId: string): SendEntry {
  return (payload) =>
    payload.kind === "single" ? onSave(payload.input, userId) : onSaveSplit(payload.input, userId);
}

export function showSent(sent: number): void {
  if (sent > 0) toast.success(`Đã gửi ${sent} khoản đang chờ`);
}

export type OfflineSyncProps = EntryActions & { userId: string };

/** Sends waiting entries when the app opens, comes to the front or gets a connection. */
export function OfflineSync({ userId, onSave, onSaveSplit }: OfflineSyncProps): null {
  const isWaiting = useOfflineEntries(userId).entries.some((entry) => entry.error === null);

  useEffect(() => {
    if (!isWaiting) return;
    let saidLogin = false;
    async function sync(): Promise<void> {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const result = await syncEntries(userId, sendWith({ onSave, onSaveSplit }, userId));
      showSent(result.sent);
      if (result.needsLogin && !saidLogin) {
        saidLogin = true;
        toast.error("Bạn đăng nhập lại để gửi các khoản đang chờ nhé.");
      }
    }
    const run = (): void => void sync();
    // A short wait: the entry has just failed when the app is already open.
    const first = window.setTimeout(run, 1_000);
    const timer = window.setInterval(run, RETRY_MS);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [isWaiting, userId, onSave, onSaveSplit]);

  return null;
}
