import { z } from "zod";

import {
  type ActionResult,
  CreateTransactionSchema,
  ERROR_CODES,
  type ErrorCode,
  SplitBillSchema,
  sumVnd,
  type Vnd,
} from "@/lib/domain";

/**
 * Entries that the server has not confirmed yet (ADR-0024). Every entry has its own key in
 * localStorage, so that writing one never touches another, not even from a second tab.
 */
const PayloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("single"), input: CreateTransactionSchema }),
  z.object({ kind: z.literal("split"), input: SplitBillSchema }),
]);
const QueuedEntrySchema = z.object({
  payload: PayloadSchema,
  queuedAt: z.string(),
  /** Why the server refused it; null when it was never answered. */
  error: z.enum(ERROR_CODES).nullable(),
});

export type QueuePayload = z.output<typeof PayloadSchema>;
export type QueuedEntry = z.output<typeof QueuedEntrySchema> & { id: string };
export type SendEntry = (payload: QueuePayload) => Promise<ActionResult<unknown>>;

const PREFIX = "offline-entry:";
const NO_ANSWER: ActionResult<never> = { ok: false, error: { code: "unexpected" } };

/** `unreadable`: entries written by another version of the app. They must not be forgotten. */
export type OfflineEntries = { entries: readonly QueuedEntry[]; unreadable: number };
export const NO_ENTRIES: OfflineEntries = { entries: [], unreadable: 0 };

/** The server or its database did not answer: the entry may be saved or not. */
export function isUnanswered(code: ErrorCode): boolean {
  return code === "unexpected";
}

/** Being sent by the screen that made them: not waiting, unless the app is closed meanwhile. */
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
const snapshots = new Map<string, OfflineEntries>();

/** The idempotency key that the server knows the entry by. */
export function payloadId(payload: QueuePayload): string {
  return payload.kind === "single" ? payload.input.clientId : payload.input.splitId;
}

export function payloadAmount(payload: QueuePayload): Vnd {
  return payload.kind === "single"
    ? payload.input.fields.amount
    : sumVnd(payload.input.parts.map((part) => part.amount));
}

const keyOf = (userId: string, id: string): string => `${PREFIX}${userId}:${id}`;

function changed(): void {
  snapshots.clear();
  for (const listener of listeners) listener();
}

/** Throws when the phone cannot store it; the caller then keeps the entry on screen. */
export function addEntry(userId: string, payload: QueuePayload, now: Date): void {
  const id = payloadId(payload);
  inFlight.add(id);
  try {
    const entry = { payload, queuedAt: now.toISOString(), error: null };
    localStorage.setItem(keyOf(userId, id), JSON.stringify(entry));
  } catch (error) {
    inFlight.delete(id);
    throw error;
  }
}

/** The screen gave up waiting for an answer: from now on the entry is shown and sent again. */
export function releaseEntry(id: string): void {
  if (inFlight.delete(id)) changed();
}

export function removeEntry(userId: string, id: string): void {
  inFlight.delete(id);
  localStorage.removeItem(keyOf(userId, id));
  changed();
}

function markFailed(userId: string, entry: QueuedEntry, error: ErrorCode): void {
  const key = keyOf(userId, entry.id);
  // Deleted by the user while it was being sent.
  if (localStorage.getItem(key) === null) return;
  const { payload, queuedAt } = entry;
  localStorage.setItem(key, JSON.stringify({ payload, queuedAt, error }));
  changed();
}

/** Waiting entries of a user, oldest first. The same object until something changes. */
export function listEntries(userId: string): OfflineEntries {
  const known = snapshots.get(userId);
  if (known) return known;
  const prefix = keyOf(userId, "");
  const entries: QueuedEntry[] = [];
  let unreadable = 0;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      if (inFlight.has(id)) continue;
      const entry = readEntry(localStorage.getItem(key));
      if (entry) entries.push({ ...entry, id });
      else unreadable += 1;
    }
  } catch {
    // Storage is not available: nothing can be waiting.
  }
  entries.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  const snapshot = entries.length + unreadable === 0 ? NO_ENTRIES : { entries, unreadable };
  snapshots.set(userId, snapshot);
  return snapshot;
}

/** An entry that cannot be read stays in the storage: another app version may understand it. */
function readEntry(text: string | null): z.output<typeof QueuedEntrySchema> | null {
  try {
    const parsed = QueuedEntrySchema.safeParse(JSON.parse(text ?? ""));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Changes made by another tab.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key.startsWith(PREFIX)) changed();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export type SyncResult = { sent: number; refused: number; needsLogin: boolean };

let running: { userId: string; result: Promise<SyncResult> } | null = null;

/** Deleting an entry while it is being sent would not stop it from being saved. */
export function isSyncing(): boolean {
  return running !== null;
}

/**
 * Sends the waiting entries one by one; only one run at a time. Refused entries are left out unless
 * `withRefused` is set, so that they are not sent again and again.
 */
export function syncEntries(
  userId: string,
  send: SendEntry,
  { withRefused = false }: { withRefused?: boolean } = {},
): Promise<SyncResult> {
  // A run that is going on does the same, unless it leaves entries out or is for another user.
  if (running?.userId === userId && !withRefused) return running.result;
  const before = running?.result ?? Promise.resolve();
  const result = before
    .then(() => sendAll(userId, send, withRefused))
    .finally(() => {
      if (running?.result === result) running = null;
      changed();
    });
  running = { userId, result };
  changed();
  return result;
}

async function sendAll(userId: string, send: SendEntry, withRefused: boolean): Promise<SyncResult> {
  let sent = 0;
  let refused = 0;
  for (const entry of listEntries(userId).entries) {
    if (entry.error !== null && !withRefused) continue;
    // Deleted by the user, or sent by another tab, while an earlier one was being sent.
    if (localStorage.getItem(keyOf(userId, entry.id)) === null) continue;
    let result: ActionResult<unknown>;
    try {
      result = await send(entry.payload);
    } catch {
      result = NO_ANSWER;
    }
    if (result.ok) {
      removeEntry(userId, entry.id);
      sent += 1;
    } else if (result.error.code === "unauthenticated") {
      return { sent, refused, needsLogin: true };
    } else if (isUnanswered(result.error.code)) {
      // The next run sends it again.
      if (!navigator.onLine) break;
    } else {
      // Also `already_saved`: the saved one is different, so the user has to compare them.
      markFailed(userId, entry, result.error.code);
      refused += 1;
    }
  }
  return { sent, refused, needsLogin: false };
}
