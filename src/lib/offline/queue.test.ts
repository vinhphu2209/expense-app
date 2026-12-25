import { beforeEach, describe, expect, it, vi } from "vitest";

import { type ErrorCode, toVnd } from "@/lib/domain";

import {
  addEntry,
  isSyncing,
  listEntries,
  payloadAmount,
  type QueuePayload,
  releaseEntry,
  removeEntry,
  type SendEntry,
  syncEntries,
} from "./queue";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
const ENVELOPE = "33333333-3333-4333-8333-333333333333";
const ENVELOPE_2 = "44444444-4444-4444-8444-444444444444";
const ACCOUNT = "55555555-5555-4555-8555-555555555555";
const occurredAt = "2026-12-25T12:00:00+07:00";
const idOf = (n: number): string => `66666666-6666-4666-8666-66666666666${n}`;

const expense = (n: number): QueuePayload => ({
  kind: "single",
  input: {
    clientId: idOf(n),
    source: "quickadd",
    fields: {
      type: "expense",
      amount: toVnd(1_000 * n),
      accountId: ACCOUNT,
      envelopeId: ENVELOPE,
      occurredAt,
      note: null,
    },
  },
});

/** Adds an entry that its screen no longer waits for. */
function wait(n: number, userId = USER): void {
  addEntry(userId, expense(n), new Date(2026, 11, 25, 12, n));
  releaseEntry(idOf(n));
}

const ids = (userId = USER): string[] => listEntries(userId).entries.map((entry) => entry.id);
const ok: SendEntry = () => Promise.resolve({ ok: true, data: null });
const refuse =
  (code: ErrorCode): SendEntry =>
  () =>
    Promise.resolve({ ok: false, error: { code } });

class FakeStorage {
  private readonly items = new Map<string, string>();
  get length(): number {
    return this.items.size;
  }
  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

beforeEach(() => {
  vi.stubGlobal("localStorage", new FakeStorage());
  vi.stubGlobal("navigator", { onLine: true });
  // Forgets the lists of the test before.
  removeEntry(USER, "none");
});

describe("the offline queue", () => {
  it("shows an entry only when its screen no longer waits for the answer", () => {
    addEntry(USER, expense(1), new Date());
    expect(ids()).toEqual([]);
    releaseEntry(idOf(1));
    expect(ids()).toEqual([idOf(1)]);
  });

  it("keeps the users apart and the oldest entry first", () => {
    wait(2);
    wait(1);
    wait(3, OTHER_USER);
    expect(ids()).toEqual([idOf(1), idOf(2)]);
    expect(ids(OTHER_USER)).toEqual([idOf(3)]);
  });

  it("reports an entry that cannot be stored", () => {
    vi.stubGlobal("localStorage", {
      ...new FakeStorage(),
      setItem: () => {
        throw new Error("full");
      },
    });
    expect(() => addEntry(USER, expense(1), new Date())).toThrow("full");
  });

  it("counts what it cannot read, without deleting it", () => {
    localStorage.setItem(`offline-entry:${USER}:x`, "{}");
    localStorage.setItem(`offline-entry:${USER}:y`, "not json");
    removeEntry(USER, "none");
    expect(listEntries(USER)).toEqual({ entries: [], unreadable: 2 });
    expect(localStorage.length).toBe(2);
  });

  it("adds up the parts of a split bill", () => {
    const parts = [
      { envelopeId: ENVELOPE, amount: toVnd(300_000) },
      { envelopeId: ENVELOPE_2, amount: toVnd(150_000) },
    ];
    const input = { splitId: idOf(1), accountId: ACCOUNT, occurredAt, note: null, parts };
    expect(payloadAmount({ kind: "split", input })).toBe(450_000);
    expect(payloadAmount(expense(2))).toBe(2_000);
  });
});

describe("syncEntries", () => {
  it("sends everything once, also when two runs start together", async () => {
    wait(1);
    wait(2);
    const send = vi.fn(ok);
    const [first] = await Promise.all([syncEntries(USER, send), syncEntries(USER, send)]);
    expect(first).toEqual({ sent: 2, refused: 0, needsLogin: false });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]?.[0]).toEqual(expense(1));
    expect(ids()).toEqual([]);
  });

  it("keeps an entry without an answer and still sends the others", async () => {
    wait(1);
    wait(2);
    const send = vi.fn(ok).mockRejectedValueOnce(new TypeError("Load failed"));
    expect((await syncEntries(USER, send)).sent).toBe(1);
    expect(ids()).toEqual([idOf(1)]);
  });

  it("stops at the first one while the phone is offline", async () => {
    wait(1);
    wait(2);
    vi.stubGlobal("navigator", { onLine: false });
    const send = vi.fn(ok).mockRejectedValue(new TypeError("Load failed"));
    await syncEntries(USER, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(ids()).toHaveLength(2);
  });

  it("keeps a refused entry with the reason, and sends it again only when asked", async () => {
    wait(1);
    await syncEntries(USER, refuse("month_already_closed"));
    expect(listEntries(USER).entries[0]?.error).toBe("month_already_closed");
    const send = vi.fn(ok);
    await syncEntries(USER, send);
    expect(send).not.toHaveBeenCalled();
    await syncEntries(USER, send, { withRefused: true });
    expect(ids()).toEqual([]);
  });

  it("keeps an entry that is saved with other values, and does not call it sent", async () => {
    wait(1);
    expect(await syncEntries(USER, refuse("already_saved"))).toMatchObject({ sent: 0, refused: 1 });
    expect(listEntries(USER).entries[0]?.error).toBe("already_saved");
  });

  it("tries again by itself when the database did not answer the server", async () => {
    wait(1);
    await syncEntries(USER, refuse("unexpected"));
    expect(listEntries(USER).entries[0]?.error).toBeNull();
    expect((await syncEntries(USER, ok)).sent).toBe(1);
  });

  it("also sends refused entries when an automatic run is going on", async () => {
    wait(1);
    await syncEntries(USER, refuse("month_already_closed"));
    wait(2);
    const automatic = syncEntries(USER, ok);
    expect(isSyncing()).toBe(true);
    const asked = syncEntries(USER, ok, { withRefused: true });
    expect([(await automatic).sent, (await asked).sent]).toEqual([1, 1]);
    expect(ids()).toEqual([]);
    expect(isSyncing()).toBe(false);
  });

  it("does not take the run of another user for its own", async () => {
    wait(1);
    wait(2, OTHER_USER);
    const results = await Promise.all([syncEntries(USER, ok), syncEntries(OTHER_USER, ok)]);
    expect(results.map(({ sent }) => sent)).toEqual([1, 1]);
  });

  it("keeps everything until the user signs in again", async () => {
    wait(1);
    wait(2);
    const send = vi.fn(refuse("unauthenticated"));
    expect(await syncEntries(USER, send)).toEqual({ sent: 0, refused: 0, needsLogin: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(listEntries(USER).entries.map((entry) => entry.error)).toEqual([null, null]);
  });

  it("does not bring back an entry that was deleted while it was being sent", async () => {
    wait(1);
    const send = vi.fn<SendEntry>((payload) => {
      removeEntry(USER, idOf(1));
      return refuse("month_already_closed")(payload);
    });
    await syncEntries(USER, send);
    expect(localStorage.length).toBe(0);
  });
});
