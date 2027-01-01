import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CloseMonthInput, monthKeyOf } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getCloseDefaults } from "../queries/months";
import { getSession } from "../session";
import { closeMonth, reopenMonth } from "./budget";
import { startRepayment } from "./repayments";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const month = monthKeyOf(new Date());
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let funds: { id: string; name: string; pour_pct: number }[];
let billsId: string;
const fundId = (name: string) => funds.find((fund) => fund.name === name)?.id ?? "";

// A surplus of 1.000.000đ. Health is at −300.000đ, Dating at −100.000đ and archived. Study is at
// −200.000đ, of which a plan pays back 100.000đ.
beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
  const envelopes = await supabase
    .from("envelopes")
    .select("id, name, rollover, pour_pct")
    .throwOnError();
  funds = envelopes.data.filter((envelope) => envelope.rollover);
  billsId = envelopes.data.find((envelope) => envelope.name === "Bills")?.id ?? "";
  await supabase
    .rpc("fn_save_budget", {
      p_month: month,
      p_income: 5_000_000,
      p_lines: envelopes.data.map(({ id, name }) => ({
        envelope_id: id,
        pct: name === "Bills" ? 20 : 0,
        assigned_amount: name === "Bills" ? 1_000_000 : 0,
        is_override: false,
      })),
    })
    .throwOnError();
  const account = await supabase
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  const spend = (name: string, amount: number) => ({
    type: "expense" as const,
    amount,
    account_id: account.data.id,
    envelope_id: fundId(name),
    occurred_at: new Date().toISOString(),
    client_id: randomUUID(),
  });
  await supabase
    .from("transactions")
    .insert([spend("Health", 300_000), spend("Study", 200_000), spend("Dating", 100_000)])
    .throwOnError();
  // Its share goes to Emergency, so that the shares still add up to 100%.
  const dating = funds.find((fund) => fund.name === "Dating");
  const emergency = funds.find((fund) => fund.name === "Emergency");
  if (!dating || !emergency) throw new Error("The default funds are missing");
  emergency.pour_pct += dating.pour_pct;
  await supabase
    .from("envelopes")
    .update({ pour_pct: emergency.pour_pct })
    .eq("id", emergency.id)
    .throwOnError();
  await supabase
    .from("envelopes")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", dating.id)
    .throwOnError();
  dating.pour_pct = 0;
  const plan = await startRepayment({
    id: randomUUID(),
    month,
    payerId: billsId,
    fundId: fundId("Study"),
    coveredId: null,
    total: 100_000,
    monthly: 50_000,
  });
  expect(plan).toMatchObject({ ok: true });
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

/** What the screen sends: `poured` is divided by percentage, after `refills` by fund name. */
async function input(
  shortfall: CloseMonthInput["shortfall"],
  refills: Record<string, number>,
  poured: number,
): Promise<CloseMonthInput> {
  const { data } = await supabase.rpc("fn_fund_balances", { p_month: month }).throwOnError();
  return {
    month,
    surplus: "keep_pouring",
    shortfall,
    overspend: [],
    choice: null,
    expectedNet: 1_000_000,
    expectedFunds: data.map(({ envelope_id, balance }) => ({
      envelopeId: envelope_id,
      before: balance,
      change:
        (refills[funds.find((fund) => fund.id === envelope_id)?.name ?? ""] ?? 0) +
        (poured / 100) * (funds.find((fund) => fund.id === envelope_id)?.pour_pct ?? 0),
    })),
  };
}

async function balanceOf(name: string): Promise<number | undefined> {
  const { data } = await supabase.rpc("fn_fund_balances", { p_month: month }).throwOnError();
  return data.find((row) => row.envelope_id === fundId(name))?.balance;
}

describe("closeMonth with a surplus and funds below zero", () => {
  const refills = { Health: 300_000, Dating: 100_000, Study: 100_000 };

  it("refuses changes that do not follow the chosen option", async () => {
    const wrong = [
      await input("refill_first", {}, 1_000_000),
      await input("by_percentage", refills, 500_000),
    ];
    for (const close of wrong) {
      expect(await closeMonth(close)).toMatchObject({
        ok: false,
        error: { code: "month_changed" },
      });
    }
  });

  it("pours by percentage by default", async () => {
    expect(await getCloseDefaults(supabase)).toMatchObject({ shortfall: "by_percentage" });
    expect(await closeMonth(await input("by_percentage", {}, 1_000_000))).toMatchObject({
      ok: true,
    });
    expect(await balanceOf("Health")).toBe(-200_000);
    expect(await balanceOf("Dating")).toBe(-100_000);
    expect(await reopenMonth(month)).toMatchObject({ ok: true });
  });

  it("refills first, except what a plan pays back, and remembers the choice", async () => {
    expect(await closeMonth(await input("refill_first", refills, 500_000))).toMatchObject({
      ok: true,
    });
    expect(await balanceOf("Health")).toBe(50_000);
    // An archived fund gets no share of the rest.
    expect(await balanceOf("Dating")).toBe(0);
    // The installments pay the other 100.000đ; 50.000đ is its share of the rest.
    expect(await balanceOf("Study")).toBe(-50_000);
    expect(await getCloseDefaults(supabase)).toMatchObject({
      surplus: "keep_pouring",
      shortfall: "refill_first",
    });
  });
});
