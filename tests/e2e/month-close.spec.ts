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
