import type { Page } from "@playwright/test";

import { expect, test, typeThousands } from "./fixtures";

const WAITING = /khoản đang chờ gửi/;

async function saveExpense(page: Page, thousands: string): Promise<void> {
  await typeThousands(page, thousands);
  await page.getByRole("button", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Lưu chi tiêu" }).click();
}

/** The service worker has kept the Quick-add page with its files. */
async function waitForKeptPage(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const kept = await caches.match("/", { cacheName: "home-v1" });
        return kept !== undefined && navigator.serviceWorker.controller !== null;
      }),
    )
    .toBe(true);
}

test("an expense saved in airplane mode is sent once after reconnecting", async ({
  signedInPage: page,
  context,
}) => {
  await context.setOffline(true);
  await saveExpense(page, "45");
  await expect(page.getByText("Đã giữ trên máy, chưa gửi")).toBeVisible();
  await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();
  await expect(page.getByLabel("Số tiền")).toHaveText("0đ");

  await context.setOffline(false);
  await expect(page.getByText("Đã gửi 1 khoản đang chờ")).toBeVisible();
  await expect(page.getByRole("button", { name: WAITING })).toHaveCount(0);

  await page.goto("/transactions");
  await expect(page.getByRole("button", { name: /-45\.000đ/ })).toHaveCount(1);
});

test("the app opens without a connection and keeps what was entered", async ({
  signedInPage: page,
  context,
}) => {
  await waitForKeptPage(page);
  await context.setOffline(true);
  await page.goto("/");
  await saveExpense(page, "30");
  await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();

  // Closed and opened again, still without a connection.
  await page.goto("/");
  await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lưu chi tiêu" })).toBeInViewport({ ratio: 1 });
  await page.goto("/budget");
  await expect(page.getByRole("heading", { name: "Không có mạng" })).toBeVisible();

  await context.setOffline(false);
  await page.goto("/");
  await expect(page.getByText("Đã gửi 1 khoản đang chờ")).toBeVisible();
  await page.goto("/transactions");
  await expect(page.getByRole("button", { name: /-30\.000đ/ })).toHaveCount(1);
});

test("the Quick-add tab works when the connection drops on another page", async ({
  signedInPage: page,
  context,
}) => {
  await waitForKeptPage(page);
  await page.goto("/transactions");
  await page.getByRole("heading", { name: "Giao dịch" }).first().waitFor();
  await context.setOffline(true);
  await page
    .getByRole("navigation", { name: "Điều hướng chính" })
    .getByRole("link", { name: "Nhập" })
    .click();
  await saveExpense(page, "25");
  await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();

  // Another page cannot be shown now, but there is a way back.
  await page.getByRole("link", { name: "Ngân sách" }).click();
  await page.getByText("Nhập khoản chi", { exact: true }).click();
  await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();
});

test.describe("without the service worker", () => {
  // Playwright cannot stop a request on a page that has one.
  test.use({ serviceWorkers: "block" });

  test("an expense whose answer takes too long is saved once", async ({ signedInPage: page }) => {
    let isFirst = true;
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST" || !isFirst) return route.fallback();
      isFirst = false;
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      return route.fulfill({ response });
    });
    await saveExpense(page, "35");
    await expect(page.getByText("Đã giữ trên máy, chưa gửi")).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole("button", { name: WAITING })).toHaveCount(0, { timeout: 10_000 });
    await page.goto("/transactions");
    await expect(page.getByRole("button", { name: /-35\.000đ/ })).toHaveCount(1);
  });

  test("a waiting expense can be deleted, and month close warns about it", async ({
    signedInPage: page,
  }) => {
    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await saveExpense(page, "20");
    await expect(page.getByRole("button", { name: "1 khoản đang chờ gửi" })).toBeVisible();
    await page.goto("/month-close");
    await page.getByRole("link", { name: /Còn 1 khoản trên máy chưa gửi/ }).click();

    await page.getByRole("button", { name: WAITING }).click();
    await expect(page.getByRole("dialog")).toContainText("20.000đ · Bills");
    await page.getByRole("button", { name: "Xóa khoản này" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Xóa" }).click();
    await expect(page.getByRole("button", { name: WAITING })).toHaveCount(0);
  });
});

test("signing out removes the kept page from the phone", async ({ signedInPage: page }) => {
  await waitForKeptPage(page);
  await page.goto("/more");
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.getByLabel("Email").waitFor();
  await expect.poll(() => page.evaluate(() => caches.has("home-v1"))).toBe(false);
});
