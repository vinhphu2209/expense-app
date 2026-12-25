import { expect, test } from "./fixtures";

test("a Shortcut logs an expense with a token until the token is revoked", async ({
  signedInPage: page,
  request,
}) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Tạo mã kết nối" }).click();
  await page.getByRole("button", { name: "Tạo mã", exact: true }).click();
  const token = await page.getByRole("status", { name: "Mã kết nối" }).innerText();
  const send = (data: object) =>
    request.post("/api/ingest", { headers: { Authorization: `Bearer ${token}` }, data });

  // No session and no redirect to the login page: the token is all that counts.
  expect((await request.get("/api/ingest", { maxRedirects: 0 })).status()).toBe(401);
  const saved = await send({ clientId: "1", amount: "20k", envelope: "unknown", note: "vé xe" });
  expect(await saved.json()).toMatchObject({ status: "pending", amount: 20_000 });

  await page.goto("/transactions");
  await page.getByRole("button", { name: /Có 1 khoản chưa chọn danh mục/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Chọn danh mục" }).click();
  await dialog.getByRole("button", { name: "Transport" }).click();
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByRole("button", { name: /Transport.*vé xe.*-20\.000đ/ })).toBeVisible();
  await expect(page.getByText(/chưa chọn danh mục/i)).toHaveCount(0);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Thu hồi mã iPhone" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Thu hồi" }).click();
  await expect(page.getByText("Đã thu hồi mã")).toBeVisible();
  expect((await send({ clientId: "2", amount: "20k" })).status()).toBe(401);
});
