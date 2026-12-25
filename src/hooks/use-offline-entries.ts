"use client";

import { useSyncExternalStore } from "react";

import {
  isSyncing,
  listEntries,
  NO_ENTRIES,
  type OfflineEntries,
  subscribe,
} from "@/lib/offline/queue";

/** Entries on this phone that the server has not confirmed yet, oldest first. */
export function useOfflineEntries(userId: string): OfflineEntries {
  return useSyncExternalStore(
    subscribe,
    () => listEntries(userId),
    () => NO_ENTRIES,
  );
}

/** Whether waiting entries are being sent right now. */
export function useIsSyncing(): boolean {
  return useSyncExternalStore(subscribe, isSyncing, () => false);
}
