import { expect, test } from "./fixtures";

test("the app can be installed on the Home Screen", async ({ page, request }) => {
  await page.goto("/login");
  const manifestLink = page.locator('link[rel="manifest"]');
  await expect(manifestLink).toHaveCount(1);
  await expect(page.locator('link[rel="apple-touch-icon"]').first()).toBeAttached();
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute(
    "content",
    "yes",
  );
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );

  const manifest = await request.get((await manifestLink.getAttribute("href")) ?? "");
  expect(manifest.status()).toBe(200);
  const { display, icons } = (await manifest.json()) as {
    display: string;
    icons: { src: string }[];
  };
  expect(display).toBe("standalone");
  expect(icons.length).toBeGreaterThan(0);
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').first().getAttribute("href");
  for (const src of [...icons.map((icon) => icon.src), appleIcon ?? ""]) {
    const icon = await request.get(src);
    expect(icon.status(), src).toBe(200);
    expect(icon.headers()["content-type"], src).toContain("image/png");
  }
});

test("no screen scrolls sideways on the iPhone", async ({ signedInPage: page }) => {
  const paths = [
    "/",
    "/transactions",
    "/budget",
    "/funds",
    "/more",
    "/settings",
    "/cover",
    "/summary",
    "/start-over",
  ];
  for (const path of paths) {
    await page.goto(path);
    await page.getByRole("main").waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});
