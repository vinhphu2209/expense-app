import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addMonths, monthKeyOf, type StartOverInput } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getFunds } from "../queries/funds";
import { getMonthOverview, toCloseInput } from "../queries/months";
import { getAccounts, getEnvelopes } from "../queries/reference";
import { getSession } from "../session";
import { startOver } from "./start-over";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const month = monthKeyOf(new Date());
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let envelopes: Awaited<ReturnType<typeof getEnvelopes>>;
let accounts: Awaited<ReturnType<typeof getAccounts>>;

beforeEach(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
  envelopes = await getEnvelopes(supabase);
  accounts = await getAccounts(supabase);
});

afterEach(async () => {
  if (user) await deleteTestUser(local, user.id);
});

const idOf = (name: string) => envelopes.find((envelope) => envelope.name === name)?.id ?? "";

/** Bills gets 20% and Sinking 10% of 10.000.000đ. */
async function plan(key: string): Promise<void> {
  const pcts = new Map([
    ["Bills", 20],
    ["Sinking", 10],
  ]);
  await supabase
    .rpc("fn_save_budget", {
      p_month: key,
      p_income: 10_000_000,
      p_lines: envelopes.map(({ id, name }) => ({
        envelope_id: id,
        pct: pcts.get(name) ?? 0,
        assigned_amount: (pcts.get(name) ?? 0) * 100_000,
        is_override: false,
      })),
    })
    .throwOnError();
}

async function spend(envelope: string | null, amount: number): Promise<void> {
  await supabase
    .from("transactions")
    .insert({
      type: "expense",
      amount,
      account_id: accounts.find((account) => account.isDefault)?.id ?? "",
      envelope_id: envelope === null ? null : idOf(envelope),
      status: envelope === null ? "pending" : "confirmed",
      occurred_at: new Date().toISOString(),
      client_id: randomUUID(),
    })
    .throwOnError();
}

/** 9.000.000đ in MoMo, 1.000.000đ in cash, 1.200.000đ owed of which 400.000đ now, 3.000.000đ saved. */
function input(expectedIncome: number, values: Partial<StartOverInput> = {}): StartOverInput {
  const amounts = new Map([
    ["MoMo", 9_000_000],
    ["Cash", 1_000_000],
    ["Shopee Later", 1_200_000],
    ["Emergency", 3_000_000],
  ]);
  const amountsOf = (items: readonly { id: string; name: string }[]) =>
    items.map(({ id, name }) => ({ id, amount: amounts.get(name) ?? 0 }));
  return {
    month,
    assets: amountsOf(accounts.filter((account) => account.type === "asset")),
    debts: amountsOf(accounts.filter((account) => account.type === "liability")),
    funds: amountsOf(envelopes.filter((envelope) => envelope.isFund && !envelope.isArchived)),
    incoming: 2_000_000,
    debtNow: 400_000,
    expectedIncome,
    ...values,
  };
}

const fundNamed = async (name: string) =>
  (await getFunds(supabase, new Date())).funds.find((fund) => fund.envelope.name === name)?.balance;

describe("startOver", () => {
  it("sets accounts, funds and income, so that the plan adds up to the real money", async () => {
    await plan(month);
    await spend("Bills", 500_000);
    // Uses up the plan of 1.000.000đ and goes 900.000đ below zero.
    await spend("Sinking", 1_900_000);
    expect(await fundNamed("Sinking")).toMatchObject({ saved: -900_000, plannedLeft: 0 });

    // 10.000.000 + 2.000.000 − 400.000 − 3.000.000 + 500.000 already spent on Bills.
    expect(await startOver(input(9_100_000))).toEqual({ ok: true, data: null });

    expect((await getAccounts(supabase)).map(({ name, balance }) => [name, balance])).toEqual([
      ["MoMo", 9_000_000],
      ["Cash", 1_000_000],
      ["Shopee Later", -1_200_000],
    ]);
    expect(await fundNamed("Emergency")).toMatchObject({ saved: 3_000_000 });
    expect(await fundNamed("Sinking")).toMatchObject({
      saved: 0,
      planned: 910_000,
      plannedLeft: 910_000,
    });
    const overview = await getMonthOverview(supabase, month);
    expect(overview?.income).toBe(9_100_000);
    expect(overview?.lines.find((line) => line.envelopeId === idOf("Bills"))).toMatchObject({
      pct: 20,
      assigned: 1_820_000,
      spent: 500_000,
    });
  });

  it("gives the same result when it is sent again", async () => {
    await plan(month);
    await spend("Sinking", 1_900_000);
    expect(await startOver(input(8_600_000))).toMatchObject({ ok: true });
    const movements = () => supabase.from("envelope_movements").select("id").throwOnError();
    const before = (await movements()).data.length;

    expect(await startOver(input(8_600_000))).toMatchObject({ ok: true });
    expect((await movements()).data).toHaveLength(before);
    expect(await fundNamed("Sinking")).toMatchObject({ saved: 0, plannedLeft: 860_000 });
    expect((await getAccounts(supabase))[0]?.balance).toBe(9_000_000);
  });

  it("keeps the transactions", async () => {
    await plan(month);
    await spend("Bills", 500_000);
    await startOver(input(9_100_000));
    const { data } = await supabase
      .from("transactions")
      .select("amount, deleted_at")
      .throwOnError();
    expect(data).toEqual([{ amount: 500_000, deleted_at: null }]);
  });

  it("refuses while an earlier month is open", async () => {
    await plan(addMonths(month, -1));
    expect(await startOver(input(8_600_000))).toMatchObject({
      error: { code: "previous_month_open" },
    });
  });

  it("refuses while an expense has no envelope", async () => {
    await plan(month);
    await spend(null, 50_000);
    expect(await startOver(input(8_600_000))).toMatchObject({
      error: { code: "pending_transactions" },
    });
  });

  it("saves nothing when the numbers changed or something is missing", async () => {
    await plan(month);
    const read = async () => [
      await getAccounts(supabase),
      toCloseInput((await getMonthOverview(supabase, month))!, envelopes, []),
    ];
    const before = await read();
    const changed = { error: { code: "month_changed" } };
    expect(await startOver(input(8_600_001))).toMatchObject(changed);
    expect(await startOver(input(8_600_000, { month: addMonths(month, 1) }))).toMatchObject(
      changed,
    );
    const { assets, debts, funds } = input(0);
    // Each of these leaves the result right, but one entry is missing or there twice.
    expect(
      await startOver(input(8_600_000, { debts: [...debts, ...debts], debtNow: 400_000 })),
    ).toMatchObject(changed);
    expect(
      await startOver(input(8_600_000, { funds: funds.filter((fund) => fund.amount > 0) })),
    ).toMatchObject(changed);
    expect(
      await startOver(input(8_600_000, { assets: [...assets, { id: randomUUID(), amount: 0 }] })),
    ).toMatchObject(changed);
    expect(await read()).toEqual(before);
  });

  it("refuses when funds and debts ask for more than there is", async () => {
    await plan(month);
    const assets = input(0).assets.map((asset) => ({ ...asset, amount: 0 }));
    expect(await startOver(input(-1_400_000, { assets }))).toMatchObject({
      error: { code: "invalid_input" },
    });
  });
});
