import { type Page, test as base } from "@playwright/test";

import {
  createTestUser,
  deleteTestUser,
  readLocalSupabase,
  type TestUser,
} from "../support/local-supabase";

/** `signedInPage`: a page of a new user who has just signed in, on the Quick-add screen. */
export const test = base.extend<{ user: TestUser; signedInPage: Page }>({
  // Playwright needs a destructured first argument.

  user: async ({}, use) => {
    const local = readLocalSupabase();
    const user = await createTestUser(local);
    await use(user);
    await deleteTestUser(local, user.id);
  },
  signedInPage: async ({ page, user }, use) => {
    await page.goto("/");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Mật khẩu").fill(user.password);
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await page.getByRole("button", { name: "Lưu chi tiêu" }).waitFor();
    await use(page);
  },
});

export { expect } from "@playwright/test";

/** Types an amount in thousands on the keypad: "45" → 45.000đ. */
export async function typeThousands(page: Page, digits: string): Promise<void> {
  const keypad = page.getByRole("group", { name: "Bàn phím số" });
  for (const digit of digits) {
    await keypad.getByRole("button", { name: digit, exact: true }).click();
  }
  await keypad.getByRole("button", { name: "Thêm ba số không" }).click();
}
