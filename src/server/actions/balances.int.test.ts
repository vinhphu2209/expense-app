import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { addMonths, monthKeyOf } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getFundHistory, getFunds } from "../queries/funds";
import { getMonthOverview } from "../queries/months";
import { getSession } from "../session";
import { setFundBalance } from "./balances";
import { closeMonth, reopenMonth } from "./budget";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const month = monthKeyOf(new Date());
const previous = addMonths(month, -1);
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let fundId: string;
let billsId: string;

// Two open months: 300.000đ planned for Emergency last month and 500.000đ this month.
beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  const { data } = await supabase.from("envelopes").select("id, name").throwOnError();
  const idOf = (name: string) => data.find((envelope) => envelope.name === name)?.id ?? "";
  fundId = idOf("Emergency");
  billsId = idOf("Bills");
  for (const [key, amount] of [
    [previous, 300_000],
    [month, 500_000],
  ] as const) {
    await supabase
      .rpc("fn_save_budget", {
        p_month: key,
        p_income: 5_000_000,
        p_lines: data.map(({ id }) => ({
          envelope_id: id,
          pct: 0,
          assigned_amount: id === fundId ? amount : 0,
          is_override: true,
        })),
      })
      .throwOnError();
  }
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

const balance = async () =>
  (await getFunds(supabase, new Date())).funds.find((fund) => fund.envelope.id === fundId)?.balance;

async function spend(amount: number): Promise<void> {
  const account = await supabase
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  await supabase
    .from("transactions")
    .insert({
      type: "expense",
      amount,
      account_id: account.data.id,
      envelope_id: fundId,
      occurred_at: new Date().toISOString(),
      client_id: randomUUID(),
    })
    .throwOnError();
}

describe("fund balances and planned contributions", () => {
  it("leaves out the contributions of every open month", async () => {
    expect(await balance()).toEqual({
      total: 800_000,
      saved: 0,
      planned: 800_000,
      plannedLeft: 800_000,
    });
    const overview = await getMonthOverview(supabase, previous);
    const planned = new Map(overview?.lines.map((line) => [line.envelopeId, line.planned]));
    expect(planned.get(fundId)).toBe(300_000);
    expect(planned.get(billsId)).toBe(0);
  });

  it("sets the balance that is shown, with the plan on top of it", async () => {
    await spend(200_000);
    expect(await balance()).toMatchObject({ saved: 0, plannedLeft: 600_000 });

    // Saving the shown number again changes nothing.
    expect(await setFundBalance({ id: fundId, balance: 0 })).toMatchObject({ ok: true });
    expect(await balance()).toMatchObject({ saved: 0, plannedLeft: 600_000 });

    expect(await setFundBalance({ id: fundId, balance: 2_000_000 })).toMatchObject({ ok: true });
    expect(await balance()).toEqual({
      total: 2_800_000,
      saved: 2_000_000,
      planned: 800_000,
      plannedLeft: 800_000,
    });
  });

  it("counts a contribution once its month is closed", async () => {
    const funds = await supabase.rpc("fn_fund_balances", { p_month: previous }).throwOnError();
    expect(funds.data.find((row) => row.envelope_id === fundId)?.balance).toBe(300_000);
    const closed = await closeMonth({
      month: previous,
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
    expect(await balance()).toMatchObject({ saved: 2_300_000, planned: 500_000 });
    const history = await getFundHistory(supabase, fundId, month);
    expect(history.map((row) => [row.month, row.isPlanned])).toEqual([
      [month, true],
      [previous, false],
    ]);

    // Reopened, it is only planned again.
    expect(await reopenMonth(previous)).toMatchObject({ ok: true });
    expect(await balance()).toMatchObject({ saved: 2_000_000, planned: 800_000 });
  });

  it("does not give back a used plan when a fund below zero is set to zero", async () => {
    await spend(3_000_000);
    expect(await balance()).toMatchObject({ saved: -200_000, plannedLeft: 0 });
    expect(await setFundBalance({ id: fundId, balance: 0 })).toMatchObject({ ok: true });
    expect(await balance()).toMatchObject({ total: 0, saved: 0, plannedLeft: 0 });
  });
});
