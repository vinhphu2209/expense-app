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
import { getMonthOverview } from "../queries/months";
import { getAccounts, getEnvelopes } from "../queries/reference";
import { getStartOver } from "../queries/start-over";
import { getSession } from "../session";
import { closeMonth } from "./budget";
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

/**
 * 9.000.000đ in MoMo, 1.000.000đ in cash, 1.200.000đ owed of which 400.000đ now, 3.000.000đ saved.
 * `before` is what the app shows at this moment, as on a page that was just opened.
 */
async function input(
  expectedIncome: number,
  values: Partial<StartOverInput> = {},
): Promise<StartOverInput> {
  const now = await getStartOver(supabase, new Date());
  const amounts = new Map([
    ["MoMo", 9_000_000],
    ["Cash", 1_000_000],
    ["Shopee Later", 1_200_000],
    ["Emergency", 3_000_000],
  ]);
  const accountsOf = (type: "asset" | "liability") =>
    now.accounts
      .filter((account) => account.type === type)
      .map(({ id, name, balance }) => ({ id, before: balance, amount: amounts.get(name) ?? 0 }));
  return {
    month: now.month,
    assets: accountsOf("asset"),
    debts: accountsOf("liability"),
    funds: now.funds.map(({ envelope, saved }) => ({
      id: envelope.id,
      before: saved,
      amount: amounts.get(envelope.name) ?? 0,
    })),
    incoming: 2_000_000,
    debtNow: 400_000,
    expectedIncome,
    ...values,
  };
}

/** Funds, what the regular envelopes have left and income that is not divided yet. */
async function plannedMoney(key = month): Promise<number> {
  const overview = await getMonthOverview(supabase, key);
  const net = await supabase.rpc("fn_month_net", { p_month: key }).throwOnError();
  const funds = await supabase.rpc("fn_fund_balances", { p_month: key }).throwOnError();
  const lines = overview?.lines ?? [];
  const assigned = lines.reduce((total, line) => total + line.assigned, 0);
  const saved = funds.data.reduce((total, fund) => total + fund.balance, 0);
  return saved + net.data + (overview?.income ?? 0) - assigned;
}

/** 10.000.000 in the accounts + 2.000.000 to come − 400.000 of debt. */
const REAL_MONEY = 11_600_000;

const code = (value: string) => ({ ok: false, error: { code: value } });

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
    expect(await startOver(await input(9_100_000))).toEqual({ ok: true, data: null });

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
    expect(await plannedMoney()).toBe(REAL_MONEY);
  });

  it("gives the same result when it is sent again", async () => {
    await plan(month);
    await spend("Sinking", 1_900_000);
    expect(await startOver(await input(8_600_000))).toMatchObject({ ok: true });
    const movements = () => supabase.from("envelope_movements").select("id").throwOnError();
    const before = (await movements()).data.length;

    expect(await startOver(await input(8_600_000))).toMatchObject({ ok: true });
    expect((await movements()).data).toHaveLength(before);
    expect(await fundNamed("Sinking")).toMatchObject({ saved: 0, plannedLeft: 860_000 });
    expect((await getAccounts(supabase))[0]?.balance).toBe(9_000_000);
  });

  it("keeps the transactions", async () => {
    await plan(month);
    await spend("Bills", 500_000);
    await startOver(await input(9_100_000));
    const { data } = await supabase
      .from("transactions")
      .select("amount, deleted_at")
      .throwOnError();
    expect(data).toEqual([{ amount: 500_000, deleted_at: null }]);
  });

  it("refuses while an earlier month is open", async () => {
    await plan(addMonths(month, -1));
    expect(await startOver(await input(8_600_000))).toMatchObject({
      error: { code: "previous_month_open" },
    });
  });

  it("refuses while an expense has no envelope", async () => {
    await plan(month);
    await spend(null, 50_000);
    expect(await startOver(await input(8_600_000))).toMatchObject({
      error: { code: "pending_transactions" },
    });
  });

  it("saves once when it is sent twice at the same time", async () => {
    await plan(month);
    const sent = await input(8_600_000);
    const results = await Promise.all([startOver(sent), startOver(sent)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual(code("month_changed"));
    expect(await fundNamed("Emergency")).toMatchObject({ saved: 3_000_000 });
    expect(await plannedMoney()).toBe(REAL_MONEY);
  });

  it("saves nothing when something changed since the page was opened", async () => {
    await plan(month);
    const sent = await input(8_600_000);
    // Spending from a fund does not change the income to divide, only the balances.
    await spend("Emergency", 100_000);
    expect(await startOver(sent)).toEqual(code("month_changed"));
    expect(await startOver(await input(8_600_001))).toEqual(code("month_changed"));
    const wrongMonth = await input(8_600_000, { month: addMonths(month, 1) });
    expect(await startOver(wrongMonth)).toEqual(code("month_changed"));
    expect((await getAccounts(supabase))[0]?.balance).toBe(-100_000);
    expect((await getMonthOverview(supabase, month))?.income).toBe(10_000_000);
  });

  it("counts covers and overspending carried in", async () => {
    await plan(addMonths(month, -1));
    await plan(month);
    const previous = addMonths(month, -1);
    await supabase
      .from("transactions")
      .insert({
        type: "expense",
        amount: 2_250_000,
        account_id: accounts[0]?.id ?? "",
        envelope_id: idOf("Bills"),
        occurred_at: `${previous.slice(0, 7)}-15T05:00:00Z`,
        client_id: randomUUID(),
      })
      .throwOnError();
    const funds = await supabase.rpc("fn_fund_balances", { p_month: previous }).throwOnError();
    const closed = await closeMonth({
      month: previous,
      surplus: "keep_pouring",
      shortfall: "by_percentage",
      overspend: [{ kind: "next_month", amount: 250_000 }],
      choice: "next_month",
      expectedNet: -250_000,
      expectedFunds: funds.data.map((row) => ({
        envelopeId: row.envelope_id,
        before: row.balance,
        change: 0,
      })),
    });
    expect(closed).toMatchObject({ ok: true });
    await spend("Bills", 700_000);
    await supabase
      .from("envelope_movements")
      .insert({
        month,
        from_envelope_id: idOf("Sinking"),
        to_envelope_id: idOf("Bills"),
        amount: 300_000,
        reason: "manual",
      })
      .throwOnError();

    // 8.600.000 + 700.000 spent − 300.000 from a fund + 250.000 carried in.
    expect(await startOver(await input(9_250_000))).toMatchObject({ ok: true });
    expect(await plannedMoney()).toBe(REAL_MONEY);
  });

  it("takes out what is still planned for archived envelopes", async () => {
    await plan(month);
    await supabase
      .from("envelopes")
      .update({ archived_at: new Date().toISOString() })
      .in("id", [idOf("Bills"), idOf("Sinking")])
      .throwOnError();
    expect(await startOver(await input(8_600_000))).toMatchObject({ ok: true });
    expect(await plannedMoney()).toBe(REAL_MONEY);
  });

  it("starts the next month over when this one is closed", async () => {
    await supabase
      .rpc("fn_save_budget", { p_month: month, p_income: 0, p_lines: [] })
      .throwOnError();
    const funds = await supabase.rpc("fn_fund_balances", { p_month: month }).throwOnError();
    const closed = await closeMonth({
      month,
      surplus: "keep_pouring",
      shortfall: "by_percentage",
      overspend: [],
      choice: null,
      expectedNet: 0,
      expectedFunds: funds.data.map((row) => ({
        envelopeId: row.envelope_id,
        before: row.balance,
        change: 0,
      })),
    });
    expect(closed).toMatchObject({ ok: true });
    const sent = await input(8_600_000);
    expect(sent.month).toBe(addMonths(month, 1));
    expect(await startOver(sent)).toMatchObject({ ok: true });
    expect(await plannedMoney(addMonths(month, 1))).toBe(REAL_MONEY);
  });

  it("refuses when funds and debts ask for more than there is", async () => {
    await plan(month);
    const assets = (await input(0)).assets.map((asset) => ({ ...asset, amount: 0 }));
    expect(await startOver(await input(-1_400_000, { assets }))).toMatchObject({
      error: { code: "invalid_input" },
    });
  });
});
