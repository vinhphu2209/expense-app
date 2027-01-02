import { randomUUID } from "node:crypto";

import { addMonths, monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser } from "../support/local-supabase";
import { expect, test } from "./fixtures";

test("starts a month over from what the user has and owes", async ({
  signedInPage: page,
  user,
}) => {
  // Fictional: last month is still open and its expense left Sinking 900.000đ below zero.
  const client = await signInTestUser(readLocalSupabase(), user);
  const month = monthKeyOf(new Date());
  const previous = addMonths(month, -1);
  const envelopes = (await client.from("envelopes").select("id, name").throwOnError()).data;
  const idOf = (name: string) => envelopes.find((envelope) => envelope.name === name)?.id ?? "";
  for (const key of [previous, month]) {
    await client
      .rpc("fn_save_budget", {
        p_month: key,
        p_income: 0,
        p_lines: envelopes.map(({ id, name }) => ({
          envelope_id: id,
          pct: name === "Bills" ? 60 : name === "Emergency" ? 40 : 0,
          assigned_amount: 0,
          is_override: false,
        })),
      })
      .throwOnError();
  }
  const { data: account } = await client
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  await client
    .from("transactions")
    .insert({
      type: "expense",
      amount: 900_000,
      account_id: account.id,
      envelope_id: idOf("Sinking"),
      occurred_at: `${previous.slice(0, 7)}-15T05:00:00Z`,
      client_id: randomUUID(),
    })
    .throwOnError();

  await page.goto("/more");
  await page.getByRole("link", { name: /Bắt đầu lại/ }).click();
  await expect(page.getByText(/Bạn cần đóng tháng/)).toBeVisible();
  await page.getByRole("link", { name: /^Đóng tháng/ }).click();
  await page.getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("link", { name: /Xem tổng kết tháng/ }).waitFor();

  await page.goto("/start-over");
  const result = page.getByRole("region", { name: "Kết quả" });
  const save = page.getByRole("button", { name: "Lưu và chia ngân sách" });
  await page.getByLabel("MoMo").fill("9000000");
  await page.getByLabel("Cash").fill("1000000");
  await page.getByLabel("Shopee Later").fill("1200000");
  await expect(result).toContainText("8.800.000đ");

  await page.getByLabel(/^Trả trong tháng/).fill("1300000");
  await expect(page.getByText("Tối đa 1.200.000đ")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel(/^Trả trong tháng/).fill("400000");

  // Without a debt there is nothing to pay, whatever was typed before.
  await page.getByLabel("Shopee Later").fill("");
  await expect(result).toContainText("10.000.000đ");
  await expect(save).toBeEnabled();
  await page.getByLabel("Shopee Later").fill("1200000");
  await page.getByLabel("Thu nhập sắp nhận").fill("500000");

  await page.getByLabel("Emergency").fill("20000000");
  await expect(result).toContainText("Đang thiếu");
  await expect(save).toBeDisabled();
  await page.getByLabel("Emergency").fill("3000000");
  await expect(result).toContainText("7.100.000đ");

  await save.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Bắt đầu lại" }).click();
  await page.waitForURL(/\/budget/);
  await expect(page.getByText("7.100.000đ").first()).toBeVisible();
  await page.getByRole("button", { name: "Sửa ngân sách" }).click();
  await expect(page.getByLabel("Thu nhập thực nhận")).toHaveValue("7.100.000");

  // Back without a page load: what was typed is not kept for a second save.
  await page.getByRole("button", { name: "Hủy" }).click();
  await page.getByRole("link", { name: "Thêm" }).click();
  await page.getByRole("link", { name: /Bắt đầu lại/ }).click();
  await expect(page.getByLabel("MoMo")).toHaveValue("9.000.000");
  await expect(page.getByLabel("Thu nhập sắp nhận")).toHaveValue("");
  await expect(page.getByLabel(/^Trả trong tháng/)).toHaveValue("1.200.000");

  await page.goto("/funds");
  await expect(page.getByRole("link", { name: /Sinking/ })).toContainText(/Sinking0đ/);
  await expect(page.getByRole("link", { name: /Emergency/ })).toContainText("3.000.000đ");
  await page.goto("/accounts");
  await expect(page.getByText("8.800.000đ")).toBeVisible();
});
