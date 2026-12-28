import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { addMonths, monthKeyOf, monthRange } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { countPendingIn, getLargestExpenses } from "./summary";

const local = readLocalSupabase();
const month = addMonths(monthKeyOf(new Date()), -1);
const { from, to } = monthRange(month);
const minutes = (iso: string, count: number) =>
  new Date(new Date(iso).getTime() + count * 60_000).toISOString();
const users: TestUser[] = [];
let supabase: Awaited<ReturnType<typeof signInTestUser>>;

beforeAll(async () => {
  users.push(await createTestUser(local), await createTestUser(local));
  const [mine, other] = await Promise.all(users.map((user) => signInTestUser(local, user)));
  if (!mine || !other) throw new Error("Two users are needed");
  supabase = mine;
  for (const client of [mine, other]) {
    const accounts = (await client.from("accounts").select("id, is_default").throwOnError()).data;
    const account = accounts.find((row) => row.is_default)?.id ?? "";
    const otherAccount = accounts.find((row) => !row.is_default)?.id ?? "";
    const envelope = (await client.from("envelopes").select("id").limit(1).single().throwOnError())
      .data.id;
    const row = (note: string, amount: number, occurredAt = minutes(from, 60)) => ({
      type: "expense" as "expense" | "income" | "transfer",
      status: "confirmed" as "confirmed" | "pending",
      source: "manual" as "manual" | "import",
      amount,
      note,
      occurred_at: occurredAt,
      account_id: account,
      to_account_id: null as string | null,
      envelope_id: envelope as string | null,
      client_id: randomUUID(),
      deleted_at: null as string | null,
    });
    const rows =
      client === other
        ? [row("other user", 9_000_000)]
        : [
            row("first minutes", 200_000, minutes(from, 30)),
            row("last minutes", 300_000, minutes(to, -30)),
            row("month before", 8_000_000, minutes(from, -30)),
            row("month after", 8_000_000, minutes(to, 30)),
            { ...row("pending", 7_000_000), status: "pending" as const, envelope_id: null },
            { ...row("income", 7_000_000), type: "income" as const, envelope_id: null },
            {
              ...row("transfer", 7_000_000),
              type: "transfer" as const,
              envelope_id: null,
              to_account_id: otherAccount,
            },
            { ...row("imported", 7_000_000), source: "import" as const },
            { ...row("deleted", 7_000_000), deleted_at: new Date().toISOString() },
          ];
    await client.from("transactions").insert(rows).throwOnError();
  }
});

afterAll(async () => {
  await Promise.all(users.map((user) => deleteTestUser(local, user.id)));
});

describe("month summary queries", () => {
  it("lists only the user's own confirmed expenses of the month in Vietnam time", async () => {
    const expenses = await getLargestExpenses(supabase, month);
    expect(expenses.map((expense) => expense.note)).toEqual(["last minutes", "first minutes"]);
  });

  it("counts pending expenses in their own month only", async () => {
    expect(await countPendingIn(supabase, month)).toBe(1);
    expect(await countPendingIn(supabase, addMonths(month, -1))).toBe(0);
  });
});
