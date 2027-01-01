import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser, type TestUser } from "../support/local-supabase";
import { expect, test } from "./fixtures";

/** Fictional month: income 10.000.000đ, 7.000.000đ for Home and 3.000.000đ to the Emergency fund. */
async function addMonth(user: TestUser): Promise<{
  /** From Home, or from the Emergency fund. */
  spend: (amount: number, from?: "Home" | "Emergency") => Promise<void>;
  /** From the Emergency fund to Home. */
  cover: (amount: number) => Promise<void>;
  /** A fund balance set by hand. */
  addToFund: (amount: number) => Promise<void>;
}> {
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
  const idOf = (name: string) => envelopes.find((envelope) => envelope.name === name)?.id ?? "";
  const home = idOf("Home");
  const fund = idOf("Emergency");
  const move = async (from: string | null, to: string, amount: number) => {
    await client
      .from("envelope_movements")
      .insert({
        month: monthKeyOf(new Date()),
        from_envelope_id: from,
        to_envelope_id: to,
        amount,
        reason: "manual",
      })
      .throwOnError();
  };
  const spend = async (amount: number, from = "Home") => {
    await client
      .from("transactions")
      .insert({
        type: "expense",
        amount,
        account_id: account.id,
        envelope_id: idOf(from),
        occurred_at: new Date().toISOString(),
        client_id: randomUUID(),
      })
      .throwOnError();
  };
  return {
    spend,
    cover: (amount) => move(fund, home, amount),
    addToFund: (amount) => move(null, fund, amount),
  };
}

const overview = (page: Page) => page.getByRole("region", { name: "Tổng quan" });

test("shows what can still be spent, then what is left for the funds", async ({
  signedInPage: page,
  user,
}) => {
  const { spend, cover, addToFund } = await addMonth(user);

  await spend(5_000_000);
  await page.goto("/budget");
  await expect(overview(page).getByText("Còn được chi")).toBeVisible();
  await expect(overview(page).getByText("2.000.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText("Đã chừa 3.000.000đ để góp Quỹ.")).toBeVisible();

  await spend(3_000_000);
  await page.reload();
  await expect(overview(page).getByText("Còn góp được vào Quỹ")).toBeVisible();
  await expect(overview(page).getByText("2.000.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText(/chi vượt đã lấn 1\.000\.000đ/)).toBeVisible();

  // Neither a balance set by hand nor a cover changes what still goes to the funds.
  await addToFund(20_000_000);
  await cover(400_000);
  await page.reload();
  await expect(overview(page).getByText(/chi vượt đã lấn 600\.000đ/)).toBeVisible();
  await expect(overview(page).getByText("2.000.000đ", { exact: true })).toBeVisible();

  await spend(2_500_000);
  await page.reload();
  await expect(overview(page).getByText("Thiếu sau khi dùng hết phần góp Quỹ")).toBeVisible();
  await expect(overview(page).getByText("500.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText(/-\d/)).toHaveCount(0);
});

test("tells spending from funds apart when the month is over its income", async ({
  signedInPage: page,
  user,
}) => {
  const { spend } = await addMonth(user);

  await spend(6_500_000);
  await page.goto("/budget");
  await expect(overview(page).getByText(/Từ Quỹ/)).toHaveCount(0);

  await spend(4_000_000, "Emergency");
  await page.reload();
  await expect(overview(page).getByText("500.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText("10.500.000đ", { exact: true })).toBeVisible();
  await expect(overview(page).getByText("Chi thường 6.500.000đ")).toBeVisible();
  await expect(overview(page).getByText("Từ Quỹ 4.000.000đ")).toBeVisible();
  await expect(
    overview(page).getByText("Quỹ được góp 3.000.000đ nhưng đã chi 4.000.000đ, vượt 1.000.000đ."),
  ).toBeVisible();
  await expect(overview(page).getByText(/Đã chừa/)).toHaveCount(0);
});

test("does not say what can be spent in a closed month", async ({ signedInPage: page, user }) => {
  const { spend } = await addMonth(user);
  await spend(5_000_000);
  await page.goto("/month-close");
  await page.getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("link", { name: /Xem tổng kết tháng/ }).waitFor();

  await page.goto(`/budget?month=${monthKeyOf(new Date())}`);
  await expect(page.getByText(/Tháng này đã đóng/)).toBeVisible();
  await expect(overview(page).getByText(/Còn được chi|Còn dư/)).toHaveCount(0);
});

test("keeps the percentage and the amount of a budget line in step", async ({
  signedInPage: page,
  user,
}) => {
  await addMonth(user);
  await page.goto("/budget");
  const edit = page.getByRole("button", { name: "Sửa ngân sách" });
  const pct = page.getByLabel("Phần trăm Home");
  const amount = page.getByLabel("Số tiền Home");
  const income = page.getByLabel("Thu nhập thực nhận");
  await edit.click();
  await expect(pct).toHaveValue("70");

  // Amount → percentage, also when the income changes.
  await amount.fill("3333000");
  await expect(pct).toHaveValue("33,33");
  await income.fill("20000000");
  await expect(amount).toHaveValue("3.333.000");
  await expect(pct).toHaveValue("16,67");

  // Percentage → amount, replacing the typed one; a half-typed percentage is left alone.
  await pct.fill("12,");
  await expect(pct).toHaveValue("12,");
  await pct.fill("12,5");
  await expect(amount).toHaveValue("");
  await expect(amount).toHaveAttribute("placeholder", "2.500.000");

  // Clearing a typed amount brings the percentage back.
  await amount.fill("5000000");
  await expect(pct).toHaveValue("25");
  await amount.fill("");
  await expect(pct).toHaveValue("12,5");

  // More than the income in one envelope is not hidden by the limit of 100%.
  await amount.fill("30000000");
  await page.getByLabel("Số tiền Emergency").fill("0");
  await expect(pct).toHaveValue("100");
  await expect(page.getByText("Tổng 150% (nên là 100%)")).toBeVisible();

  // Rounded percentages add up to 100,01%, but the amounts add up to the income.
  await income.fill("30000000");
  await amount.fill("3703500");
  await page.getByLabel("Số tiền Emergency").fill("26296500");
  await expect(pct).toHaveValue("12,35");
  await expect(page.getByLabel("Phần trăm Emergency")).toHaveValue("87,66");
  await expect(page.getByText("Tổng 100%", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await edit.click();
  await expect(amount).toHaveValue("3.703.500");
  await expect(pct).toHaveValue("12,35");

  const client = await signInTestUser(readLocalSupabase(), user);
  const { data } = await client
    .from("budget_lines")
    .select("pct, assigned_amount, envelopes!inner(name)")
    .eq("envelopes.name", "Home")
    .single()
    .throwOnError();
  expect(data).toMatchObject({ pct: 12.35, assigned_amount: 3_703_500 });
});
