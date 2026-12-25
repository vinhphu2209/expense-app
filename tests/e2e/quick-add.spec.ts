import { expect, test, typeThousands } from "./fixtures";

const FOOD = "Food & Groceries";

test("an expense is saved and shows up in the transactions and the budget", async ({
  signedInPage: page,
}) => {
  await typeThousands(page, "45");
  await expect(page.getByLabel("Số tiền")).toHaveText("45.000đ");
  await page
    .getByRole("group", { name: "Danh mục chi tiêu" })
    .getByRole("button", { name: "Tất cả" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: FOOD }).click();
  await page.getByLabel("Ghi chú").fill("bún chả");
  const save = page.getByRole("button", { name: "Lưu chi tiêu" });
  // Reachable without scrolling, or logging an expense takes too long (plan P1-03).
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(page.getByText("Đã lưu chi tiêu 45.000đ")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
  await nav.getByRole("link", { name: "Giao dịch" }).click();
  await expect(page.getByRole("button", { name: /bún chả.*-45\.000đ/ })).toBeVisible();

  await nav.getByRole("link", { name: "Ngân sách" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: FOOD })).toContainText("45.000đ");
});

test("a bill is split across two envelopes", async ({ signedInPage: page }) => {
  await typeThousands(page, "450");
  await page.getByRole("button", { name: "Tách" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Danh mục 1", { exact: true }).selectOption(FOOD);
  await dialog.getByLabel("Danh mục 2", { exact: true }).selectOption("Home");
  await dialog.getByLabel("Số tiền danh mục 2").fill("150000");
  await expect(dialog.getByLabel("Phần còn lại")).toHaveText("300.000đ");
  await dialog.getByRole("button", { name: "Lưu 2 khoản chi" }).click();
  await expect(page.getByText("Đã lưu chi tiêu 450.000đ")).toBeVisible();

  await page.goto("/transactions");
  await expect(page.getByRole("button", { name: /Food & Groceries.*-300\.000đ/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Home.*-150\.000đ/ })).toBeVisible();
});

test.describe("without the service worker", () => {
  // Playwright cannot stop a request on a page that has one.
  test.use({ serviceWorkers: "block" });

  test("a retry after a lost answer saves the expense once", async ({ signedInPage: page }) => {
    await page.goto("/?amount=30k");
    await page.getByRole("button", { name: "Bills" }).click();
    let isLost = false;
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST" || isLost) return route.fallback();
      isLost = true;
      // The server saves the entry, but the phone never gets the answer.
      await route.fetch();
      return route.abort();
    });
    await page.getByRole("button", { name: "Lưu chi tiêu" }).click();
    await expect(page.getByText("Đã giữ trên máy, chưa gửi")).toBeVisible();
    await expect(page.getByText("Đã gửi 1 khoản đang chờ")).toBeVisible();

    await page.goto("/transactions");
    await expect(page.getByRole("button", { name: /-30\.000đ/ })).toHaveCount(1);
  });
});
