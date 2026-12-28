import { randomUUID } from "node:crypto";

import { monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser } from "../support/local-supabase";
import { expect, test } from "./fixtures";

test("a contribution is only planned until the month is closed", async ({
  signedInPage: page,
  user,
}) => {
  // Fictional: income 10.000.000đ, 7.000.000đ for Home (all spent) and 3.000.000đ to Emergency.
  const client = await signInTestUser(readLocalSupabase(), user);
  const envelopes = (await client.from("envelopes").select("id, name").throwOnError()).data;
  const idOf = (name: string) => envelopes.find((envelope) => envelope.name === name)?.id ?? "";
  const pcts = new Map([
    ["Home", 70],
    ["Emergency", 30],
  ]);
  await client
    .rpc("fn_save_budget", {
      p_month: monthKeyOf(new Date()),
      p_income: 10_000_000,
      p_lines: envelopes.map(({ id, name }) => ({
        envelope_id: id,
        pct: pcts.get(name) ?? 0,
        assigned_amount: (pcts.get(name) ?? 0) * 100_000,
        is_override: false,
      })),
    })
    .throwOnError();
  const { data: account } = await client
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  const spend = async (envelope: string, amount: number) => {
    await client
      .from("transactions")
      .insert({
        type: "expense",
        amount,
        account_id: account.id,
        envelope_id: idOf(envelope),
        occurred_at: new Date().toISOString(),
        client_id: randomUUID(),
      })
      .throwOnError();
  };
  await spend("Home", 7_000_000);
  const emergency = page.getByRole("link", { name: /Emergency/ });

  await page.goto("/funds");
  await expect(page.getByText(/Dự tính góp thêm 3\.000\.000đ/)).toBeVisible();
  await expect(emergency).toContainText("Dự tính góp 3.000.000đ");
  await expect(emergency).toContainText(/Emergency0đ/);

  await spend("Emergency", 1_000_000);
  await page.reload();
  await expect(emergency).toContainText("Còn chi được 2.000.000đ, gồm phần dự tính góp");
  await expect(emergency).toContainText(/Emergency0đ/);

  // The balance set by hand is what the page shows; the plan comes on top of it.
  await emergency.click();
  await page.getByLabel("Đặt lại số dư").getByRole("textbox").fill("5000000");
  await page.getByRole("button", { name: "Lưu số dư" }).click();
  await expect(page.getByText("Đã cập nhật số dư")).toBeVisible();
  await expect(page.getByText("5.000.000đ", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Dự tính góp 3\.000\.000đ\./)).toBeVisible();

  await page.goto("/summary");
  const balances = page.getByRole("region", { name: "Số dư quỹ" });
  await expect(balances.getByText(/Dự tính góp 3\.000\.000đ/)).toBeVisible();
  await expect(balances.getByText("5.000.000đ", { exact: true })).toBeVisible();

  await page.goto("/month-close");
  await expect(page.getByText("Trước 5.000.000đ · Góp 3.000.000đ")).toBeVisible();
  await page.getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("link", { name: /Xem tổng kết tháng/ }).waitFor();

  await page.goto("/funds");
  await expect(emergency).toContainText("8.000.000đ");
});
