import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser, type TestUser } from "../support/local-supabase";
import { expect, test } from "./fixtures";

/** Fictional month: income 10.000.000đ, 7.000.000đ for Home and 3.000.000đ to the Emergency fund. */
async function addMonth(user: TestUser): Promise<(amount: number) => Promise<void>> {
  const client = await signInTestUser(readLocalSupabase(), user);
  const envelopes = (await client.from("envelopes").select("id, name").throwOnError()).data;
  const amounts = new Map([
    ["Home", 7_000_000],
    ["Emergency", 3_000_000],
  ]);
  await client
    .rpc("fn_save_budget", {
      p_month: monthKeyOf(new Date()),
      p_income: 10_000_000,
      p_lines: envelopes.map(({ id, name }) => ({
        envelope_id: id,
        pct: 0,
        assigned_amount: amounts.get(name) ?? 0,
        is_override: true,
      })),
    })
    .throwOnError();
  const { data: account } = await client
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  const home = envelopes.find(({ name }) => name === "Home")?.id ?? "";
  return async (amount) => {
    await client
      .from("transactions")
      .insert({
        type: "expense",
        amount,
        account_id: account.id,
        envelope_id: home,
        occurred_at: new Date().toISOString(),
        client_id: randomUUID(),
      })
      .throwOnError();
  };
}

const overview = (page: Page) => page.getByRole("region", { name: "Tổng quan" });

test("shows what can still be spent, then what is left for the funds", async ({
  signedInPage: page,
  user,
}) => {
  const spend = await addMonth(user);

  await spend(5_000_000);
  await page.goto("/budget");
  await expect(overview(page).getByText("Còn được chi")).toBeVisible();
  await expect(overview(page).getByText("2.000.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText("Đã chừa 3.000.000đ để góp Quỹ.")).toBeVisible();

  await spend(3_000_000);
  await page.reload();
  await expect(overview(page).getByText("Còn góp được vào Quỹ")).toBeVisible();
  await expect(overview(page).getByText("2.000.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText(/chi thường đã lấn 1\.000\.000đ/)).toBeVisible();

  await spend(2_500_000);
  await page.reload();
  await expect(overview(page).getByText("Thiếu sau khi dùng hết phần góp Quỹ")).toBeVisible();
  await expect(overview(page).getByText("500.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText(/-\d/)).toHaveCount(0);
});
