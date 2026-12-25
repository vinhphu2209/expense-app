import { randomUUID } from "node:crypto";

import { addMonths, monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser } from "../support/local-supabase";
import { expect, test, typeThousands } from "./fixtures";

test("a month closes only when its overspending is covered", async ({ signedInPage: page }) => {
  // A new user has no income yet, so every expense is overspending and every fund is empty.
  await typeThousands(page, "45");
  await page.getByRole("button", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Lưu chi tiêu" }).click();
  await expect(page.getByText("Đã lưu chi tiêu 45.000đ")).toBeVisible();

  await page.goto("/month-close");
  const close = page.getByRole("button", { name: "Đóng tháng" });
  await expect(close).toBeDisabled();
  await expect(page.getByText("Để nguyên")).toHaveCount(0);

  await page.getByRole("radio", { name: /Lấy từ một quỹ/ }).click();
  await expect(page.getByText(/Còn thiếu 45\.000đ nên chưa đóng tháng được/)).toBeVisible();
  await expect(close).toBeDisabled();

  await page.getByRole("radio", { name: /Chuyển sang tháng sau/ }).click();
  await close.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await expect(page.getByText(/Đã đóng tháng/)).toBeVisible();
});

test("combines a loan, a smaller budget and next month to cover overspending", async ({
  signedInPage: page,
  user,
}) => {
  // Fictional: Bills overspends 3.000.000đ of its 2.000.000đ, and Emergency holds 2.500.000đ.
  const client = await signInTestUser(readLocalSupabase(), user);
  const month = monthKeyOf(new Date());
  const envelopes = (await client.from("envelopes").select("id, name").throwOnError()).data;
  const idOf = (name: string) => envelopes.find((envelope) => envelope.name === name)?.id ?? "";
  const line = (name: string, pct: number, amount: number) => ({
    envelope_id: idOf(name),
    pct,
    assigned_amount: amount,
    is_override: true,
  });
  await client
    .rpc("fn_save_budget", {
      p_month: month,
      p_income: 10_000_000,
      p_lines: [line("Bills", 20, 2_000_000), line("Emergency", 25, 2_500_000)],
    })
    .throwOnError();
  const { data: net } = await client.rpc("fn_month_net", { p_month: month }).throwOnError();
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
      amount: net + 3_000_000,
      account_id: account.id,
      envelope_id: idOf("Bills"),
      occurred_at: new Date().toISOString(),
      client_id: randomUUID(),
    })
    .throwOnError();

  await page.goto("/month-close");
  const close = page.getByRole("button", { name: "Đóng tháng" });
  await page.getByRole("radio", { name: /Kết hợp nhiều cách/ }).click();
  await expect(page.getByText("Còn thiếu 3.000.000đ")).toBeVisible();

  await page.getByRole("button", { name: "Mượn quỹ, trả góp" }).click();
  const loan = page.getByRole("group", { name: "Cách 1: Mượn quỹ, trả góp" });
  await loan.getByLabel("Quỹ").selectOption(idOf("Emergency"));
  // Filled in with all that the fund has.
  await expect(loan.getByLabel("Số tiền mượn")).toHaveValue("2.500.000");
  await loan.getByLabel("Số tiền mượn").fill("3000000");
  await expect(page.getByText(/Điền nốt các ô còn trống/)).toBeVisible();
  await loan.getByLabel("Số tiền mượn").fill("2000000");
  await loan.getByLabel("Trả từ ngân sách của").selectOption(idOf("Bills"));
  await loan.getByLabel("Mỗi tháng").fill("500000");
  await expect(loan.getByText(/trả xong sau 4 tháng/)).toBeVisible();

  await page.getByRole("button", { name: "Giảm ngân sách tháng sau" }).click();
  const cut = page.getByRole("group", { name: "Cách 2: Giảm ngân sách tháng sau" });
  await cut.getByLabel(/Giảm ngân sách/).selectOption(idOf("Bills"));
  await cut.getByLabel("Số tiền").fill("700000");
  await expect(page.getByText("Còn thiếu 300.000đ")).toBeVisible();
  await expect(close).toBeDisabled();

  await page.getByRole("button", { name: "Chuyển sang tháng sau", exact: true }).click();
  await expect(page.getByText("Đã đủ")).toBeVisible();
  await expect(page.getByText("Tháng sau sẽ bị trừ 300.000đ.")).toBeVisible();

  await close.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await expect(page.getByText(/Đã đóng tháng/)).toBeVisible();

  const next = addMonths(month, 1);
  const moved = async () => {
    const { data } = await client
      .from("v_envelope_month")
      .select("envelope_id, moved")
      .eq("month", next)
      .neq("moved", 0)
      .throwOnError();
    return new Map(data.map((row) => [row.envelope_id, row.moved]));
  };
  expect(await moved()).toEqual(
    new Map([
      [idOf("Bills"), -1_200_000],
      [idOf("Emergency"), 500_000],
    ]),
  );

  await page.getByRole("button", { name: /Mở lại/ }).click();
  await expect(page.getByRole("radio", { name: /Kết hợp nhiều cách/ })).toBeVisible();
  expect(await moved()).toEqual(new Map());
});
