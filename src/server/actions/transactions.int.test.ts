import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { CreateTransactionInput, SplitBillInput } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getSession } from "../session";
import {
  createSplit,
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "./transactions";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let accountId: string;
let food: string;
let home: string;

beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  const accounts = await supabase.from("accounts").select("id").eq("is_default", true).single();
  const envelopes = await supabase.from("envelopes").select("id").eq("rollover", false).limit(2);
  if (accounts.error) throw accounts.error;
  if (envelopes.error) throw envelopes.error;
  accountId = accounts.data.id;
  food = envelopes.data[0]!.id;
  home = envelopes.data[1]!.id;
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

function signIn(): void {
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
}

const expense = (amount: number, clientId: string = randomUUID()): CreateTransactionInput => ({
  clientId,
  source: "quickadd",
  fields: {
    type: "expense",
    amount,
    accountId,
    envelopeId: food,
    note: "lunch",
    occurredAt: "2026-12-10T12:00:00+07:00",
  },
});

const bill = (homeAmount: number, splitId: string = randomUUID()): SplitBillInput => ({
  splitId,
  accountId,
  occurredAt: "2026-12-10T12:00:00+07:00",
  note: "",
  parts: [
    { envelopeId: food, amount: 200_000 },
    { envelopeId: home, amount: homeAmount },
  ],
});

async function savedAs(id: string) {
  const { data, error } = await supabase
    .from("transactions")
    .select("amount, deleted_at")
    .or(`client_id.eq.${id},split_id.eq.${id}`)
    .order("amount");
  if (error) throw error;
  return data;
}

describe("createTransaction", () => {
  it("saves one row when the same entry is sent twice, also at the same time", async () => {
    signIn();
    const input = expense(45_000);
    const results = await Promise.all([createTransaction(input), createTransaction(input)]);
    results.push(await createTransaction(input));
    const ids = results.map((result) => (result.ok ? result.data.id : result.error.code));
    expect(new Set(ids).size).toBe(1);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await savedAs(input.clientId)).toEqual([{ amount: 45_000, deleted_at: null }]);
  });

  it("never overwrites an earlier entry with other values", async () => {
    signIn();
    const input = expense(45_000);
    await createTransaction(input);
    expect(await createTransaction(expense(50_000, input.clientId))).toEqual({
      ok: false,
      error: { code: "already_saved" },
    });
    expect(await savedAs(input.clientId)).toEqual([{ amount: 45_000, deleted_at: null }]);
  });

  it("does not bring a deleted entry back", async () => {
    signIn();
    const input = expense(45_000);
    const created = await createTransaction(input);
    if (!created.ok) throw new Error(created.error.code);
    expect((await deleteTransaction(created.data.id)).ok).toBe(true);
    expect(await createTransaction(input)).toMatchObject({ error: { code: "already_saved" } });
    expect(await savedAs(input.clientId)).toMatchObject([{ deleted_at: expect.any(String) }]);
  });

  it("refuses visitors without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    const input = expense(45_000);
    expect(await createTransaction(input)).toMatchObject({ error: { code: "unauthenticated" } });
    expect(await savedAs(input.clientId)).toEqual([]);
  });

  it("refuses an entry that waited on the phone for another user", async () => {
    signIn();
    const input = expense(45_000);
    const refused = { error: { code: "unauthenticated" } };
    expect(await createTransaction(input, randomUUID())).toMatchObject(refused);
    expect(await createSplit(bill(100_000, input.clientId), randomUUID())).toMatchObject(refused);
    expect(await savedAs(input.clientId)).toEqual([]);
    expect((await createTransaction(input, user.id)).ok).toBe(true);
  });
});

describe("createSplit", () => {
  it("saves every part once when the bill is sent twice, also at the same time", async () => {
    signIn();
    const input = bill(100_000);
    const results = await Promise.all([createSplit(input), createSplit(input)]);
    results.push(await createSplit(input));
    expect(results.every((result) => result.ok)).toBe(true);
    expect((await savedAs(input.splitId)).map((row) => row.amount)).toEqual([100_000, 200_000]);
  });

  it("does not take a part of a bill for a normal expense, or the other way round", async () => {
    signIn();
    const split = bill(100_000);
    await createSplit(split);
    const firstPart = expense(200_000, split.splitId);
    firstPart.fields.note = "";
    expect(await createTransaction(firstPart)).toMatchObject({ error: { code: "already_saved" } });

    const single = expense(200_000);
    await createTransaction(single);
    expect(await createSplit(bill(100_000, single.clientId))).toMatchObject({
      error: { code: "already_saved" },
    });
    expect(await savedAs(single.clientId)).toHaveLength(1);
  });

  it("saves nothing when one envelope does not exist", async () => {
    signIn();
    const input = bill(100_000);
    input.parts[1] = { envelopeId: randomUUID(), amount: 100_000 };
    expect(await createSplit(input)).toMatchObject({ error: { code: "invalid_input" } });
    expect(await savedAs(input.splitId)).toEqual([]);
  });
});

describe("updateTransaction and deleteTransaction", () => {
  it("keep the earlier versions in the audit log and never remove the row", async () => {
    signIn();
    const input = expense(45_000);
    const created = await createTransaction(input);
    if (!created.ok) throw new Error(created.error.code);
    const { id } = created.data;

    const changed = { ...input.fields, amount: 60_000 };
    expect((await updateTransaction({ id, fields: changed })).ok).toBe(true);
    expect((await deleteTransaction(id)).ok).toBe(true);
    expect(await deleteTransaction(id)).toMatchObject({ error: { code: "not_found" } });

    expect(await savedAs(input.clientId)).toMatchObject([{ amount: 60_000 }]);
    const { data } = await supabase.from("audit_log").select("before").eq("row_id", id).order("id");
    expect(data?.map((row) => (row.before as { amount: number }).amount)).toEqual([45_000, 60_000]);
  });
});
