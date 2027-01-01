import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { addMonths, type CloseMonthInput, monthKeyOf } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getSession } from "../session";
import { closeMonth, reopenMonth } from "./budget";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const month = monthKeyOf(new Date());
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let ids: Map<string, string>;
const idOf = (name: string) => ids.get(name) ?? "";

// Bills overspends 1.000.000đ of its 500.000đ; Emergency holds 600.000đ.
beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  const envelopes = await supabase.from("envelopes").select("id, name").throwOnError();
  ids = new Map(envelopes.data.map((envelope) => [envelope.name, envelope.id]));
  const line = (name: string, assigned: number, pct: number) => ({
    envelope_id: idOf(name),
    pct,
    assigned_amount: assigned,
    is_override: true,
  });
  await supabase
    .rpc("fn_save_budget", {
      p_month: month,
      p_income: 5_000_000,
      p_lines: [line("Bills", 500_000, 10), line("Emergency", 600_000, 0)],
    })
    .throwOnError();
  const net = await supabase.rpc("fn_month_net", { p_month: month }).throwOnError();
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
      amount: net.data + 1_000_000,
      account_id: account.data.id,
      envelope_id: idOf("Bills"),
      occurred_at: new Date().toISOString(),
      client_id: randomUUID(),
    })
    .throwOnError();
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

/** What the screen sends: every fund with its balance and the change that the parts make. */
async function input(
  overspend: CloseMonthInput["overspend"],
  choice: CloseMonthInput["choice"],
): Promise<CloseMonthInput> {
  const { data } = await supabase.rpc("fn_fund_balances", { p_month: month }).throwOnError();
  const expectedFunds = data.map(({ envelope_id, balance }) => ({
    envelopeId: envelope_id,
    before: balance,
    change: overspend.reduce(
      (sum, part) => ("fundId" in part && part.fundId === envelope_id ? sum - part.amount : sum),
      0,
    ),
  }));
  return {
    month,
    surplus: "keep_pouring",
    shortfall: "by_percentage",
    overspend,
    choice,
    expectedNet: -1_000_000,
    expectedFunds,
  };
}

describe("closeMonth with overspending", () => {
  it("refuses parts that cover too little or too much", async () => {
    for (const amount of [999_999, 1_000_001]) {
      const result = await closeMonth(await input([{ kind: "next_month", amount }], "next_month"));
      expect(result).toMatchObject({ ok: false, error: { code: "invalid_input" } });
    }
  });

  it("refuses a cut above the budget of next month", async () => {
    const cut = { kind: "budget" as const, envelopeId: idOf("Bills"), amount: 1_000_000 };
    expect(await closeMonth(await input([cut], "combined"))).toMatchObject({
      ok: false,
      error: { code: "month_changed" },
    });
  });

  it("combines a loan, a cut and next month, and remembers no preset", async () => {
    const overspend: CloseMonthInput["overspend"] = [
      {
        kind: "loan",
        fundId: idOf("Emergency"),
        amount: 600_000,
        payerId: idOf("Bills"),
        monthly: 200_000,
      },
      { kind: "budget", envelopeId: idOf("Bills"), amount: 300_000 },
      { kind: "next_month", amount: 100_000 },
    ];
    expect(await closeMonth(await input(overspend, "combined"))).toMatchObject({ ok: true });
    const next = await supabase
      .from("v_envelope_month")
      .select("moved")
      .eq("month", addMonths(month, 1))
      .eq("envelope_id", idOf("Bills"))
      .single()
      .throwOnError();
    expect(next.data.moved).toBe(-500_000);
    const settings = await supabase.from("settings").select("close_overspend").single();
    expect(settings.data?.close_overspend).toBe("combined");
    expect(await reopenMonth(month)).toMatchObject({ ok: true });
  });

  it("remembers the quick choice that was used", async () => {
    const parts = [{ kind: "next_month" as const, amount: 1_000_000 }];
    expect(await closeMonth(await input(parts, "next_month"))).toMatchObject({ ok: true });
    const settings = await supabase.from("settings").select("close_overspend").single();
    expect(settings.data?.close_overspend).toBe("next_month");
    expect(await reopenMonth(month)).toMatchObject({ ok: true });
  });

  it("still closes a month without overspending", async () => {
    await supabase
      .from("envelope_movements")
      .insert({ month, to_envelope_id: idOf("Bills"), amount: 1_000_000, reason: "manual" })
      .throwOnError();
    const closed = await closeMonth({ ...(await input([], null)), expectedNet: 0 });
    expect(closed).toMatchObject({ ok: true });
  });
});
