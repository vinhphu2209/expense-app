import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { addMonths, monthKeyOf } from "@/lib/domain";

import { readLocalSupabase, signInTestUser, type TestUser } from "../support/local-supabase";
import { expect, test } from "./fixtures";

/**
 * Fictional month: income 20.000.000đ, of which 7.000.000đ for regular envelopes. Food is 500.000đ
 * over budget and 1.000.000đ is spent from the Health fund, so 11.700.000đ of 13.000.000đ is kept.
 */
async function addMonth(user: TestUser): Promise<void> {
  const client = await signInTestUser(readLocalSupabase(), user);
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
      p_month: monthKeyOf(new Date()),
      p_income: 20_000_000,
      p_lines: [
        line("Home", 15, 3_000_000),
        line("Food & Groceries", 15, 3_000_000),
        line("Transport", 5, 1_000_000),
        line("Health", 15, 3_000_000),
        line("Emergency", 50, 10_000_000),
        // A new user starts with a sample budget for these.
        ...envelopes
          .filter(
            ({ name }) =>
              !["Home", "Food & Groceries", "Transport", "Health", "Emergency"].includes(name),
          )
          .map(({ name }) => line(name, 0, 0)),
      ],
    })
    .throwOnError();
  const { data: account } = await client
    .from("accounts")
    .select("id")
    .eq("is_default", true)
    .single()
    .throwOnError();
  const expense = (envelope: string, amount: number, note: string | null) => ({
    type: "expense" as const,
    amount,
    account_id: account.id,
    envelope_id: idOf(envelope),
    note,
    occurred_at: new Date().toISOString(),
    client_id: randomUUID(),
  });
  await client
    .from("transactions")
    .insert([
      expense("Home", 3_000_000, "Tiền nhà"),
      expense("Food & Groceries", 2_300_000, "Đi siêu thị"),
      expense("Food & Groceries", 1_200_000, null),
      expense("Transport", 800_000, "Bảo dưỡng xe"),
      expense("Health", 1_000_000, "Khám răng"),
    ])
    .throwOnError();
}

async function openSummary(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Thêm" }).click();
  await page.getByRole("link", { name: /Tổng kết tháng/ }).click();
  await expect(page.getByRole("heading", { name: "Tổng kết tháng" })).toBeVisible();
}

test("shows where the money went and what was kept", async ({ signedInPage: page, user }) => {
  await addMonth(user);
  await openSummary(page);

  const result = page.getByRole("region", { name: "Kết quả" });
  await expect(result.getByText("11.700.000đ", { exact: true })).toBeVisible();
  await expect(result.getByText("59% thu nhập · Dự tính 13.000.000đ")).toBeVisible();
  await expect(result.getByText("1 danh mục vượt ngân sách, tổng 500.000đ")).toBeVisible();
  await expect(
    result.getByText("Để dành ít hơn dự tính 1.300.000đ (đã chi từ quỹ 1.000.000đ)"),
  ).toBeVisible();

  const spending = page.getByRole("region", { name: "Tiền đi đâu" }).getByRole("listitem");
  await expect(spending).toHaveCount(4);
  await expect(spending.first()).toContainText("Food & Groceries");
  await expect(spending.first()).toContainText("3.500.000đ");
  const largest = page.getByRole("region", { name: "Khoản chi lớn nhất" }).getByRole("listitem");
  await expect(largest.first()).toContainText("Tiền nhà");

  await page.goto(`/summary?month=${addMonths(monthKeyOf(new Date()), 1)}`);
  await expect(page.getByText("Tháng này chưa bắt đầu.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi hoặc lưu ảnh" })).toHaveCount(0);
});

test("opens from month close, without a warning that numbers change", async ({
  signedInPage: page,
  user,
}) => {
  await addMonth(user);
  await page.goto("/month-close");
  // Regular envelopes have 7.000.000đ and spent 7.300.000đ.
  await page.getByRole("radio", { name: /Chuyển sang tháng sau/ }).click();
  await page.getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Đóng tháng" }).click();
  await page.getByRole("link", { name: /Xem tổng kết tháng/ }).click();
  await expect(page.getByText("Để dành được", { exact: true })).toBeVisible();
  await expect(page.getByText(/còn thay đổi/)).toHaveCount(0);
});

test("shares the summary as an image", async ({ signedInPage: page, user }) => {
  await addMonth(user);
  await page.evaluate(() => {
    Object.assign(navigator, {
      canShare: () => true,
      share: async ({ files }: ShareData) => {
        const file = files?.[0];
        if (!file) return;
        const { width } = await createImageBitmap(file);
        document.title = `${file.name} ${file.type} ${width}`;
      },
    });
  });
  await openSummary(page);
  await page.getByRole("button", { name: "Gửi hoặc lưu ảnh" }).click();
  const month = monthKeyOf(new Date()).slice(0, 7);
  await expect(page).toHaveTitle(`tong-ket-${month}.png image/png 1080`);
});

test("downloads the image without a share sheet", async ({ signedInPage: page, user }) => {
  await addMonth(user);
  await page.evaluate(() => {
    Object.assign(navigator, { canShare: () => false });
  });
  await openSummary(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Gửi hoặc lưu ảnh" }).click();
  const file = await readFile(await (await download).path());
  expect(file.subarray(1, 4).toString()).toBe("PNG");
});
