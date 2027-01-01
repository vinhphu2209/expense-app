import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { addMonths, type MonthKey, monthKeyOf } from "@/lib/domain";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { getSession } from "../session";
import { planMonth, saveBudget } from "./budget";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const month = monthKeyOf(new Date());
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let home: string;

beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  const envelope = await supabase
    .from("envelopes")
    .select("id")
    .eq("name", "Home")
    .single()
    .throwOnError();
  home = envelope.data.id;
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

async function homeLine(of: MonthKey) {
  const { data } = await supabase
    .from("budget_lines")
    .select("pct, assigned_amount, is_override, budget_months!inner(month)")
    .eq("envelope_id", home)
    .eq("budget_months.month", of)
    .single()
    .throwOnError();
  return data;
}

const save = (pct: number, overrideAmount: number | null) =>
  saveBudget({
    month,
    income: 20_000_000,
    lines: [{ envelopeId: home, pct, overrideAmount }],
  });

it("stores at most 100% for an amount above the income", async () => {
  expect(await save(10, 30_000_000)).toMatchObject({ ok: true });
  expect(await homeLine(month)).toMatchObject({ pct: 100, assigned_amount: 30_000_000 });
});

it("a typed percentage replaces a saved amount", async () => {
  await save(10, null);
  expect(await homeLine(month)).toMatchObject({
    pct: 10,
    assigned_amount: 2_000_000,
    is_override: false,
  });
});

it("the next month copies the percentage of a typed amount", async () => {
  await save(10, 3_333_000);
  expect(await homeLine(month)).toMatchObject({
    pct: 16.67,
    assigned_amount: 3_333_000,
    is_override: true,
  });

  const next = addMonths(month, 1);
  expect(await planMonth(next)).toMatchObject({ ok: true });
  expect(await homeLine(next)).toMatchObject({
    pct: 16.67,
    assigned_amount: 3_334_000,
    is_override: false,
  });
});
