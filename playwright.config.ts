import { defineConfig, devices } from "@playwright/test";

import { readLocalSupabase } from "./tests/support/local-supabase";

// End-to-end tests on the local Supabase stack: docs/conventions/files-and-folders.md §3.9.
const PORT = 3100;
const local = readLocalSupabase();
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "iphone",
      // The whole screen, as in the installed PWA (ADR-0009).
      use: { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    // The production build: what runs on the iPhone, without the development overlay.
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_APP_ENV: "development",
      NEXT_PUBLIC_SUPABASE_URL: local.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.publishableKey,
    },
  },
});
