import { defineConfig } from "vitest/config";

// Integration tests against the local Supabase stack: docs/conventions/files-and-folders.md §3.9.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // Outside Next.js the package does not exist; its own empty file does nothing.
    alias: { "server-only": "next/dist/compiled/server-only/empty.js" },
  },
  test: {
    environment: "node",
    include: ["src/server/**/*.int.test.ts"],
    restoreMocks: true,
    hookTimeout: 30_000,
    // For importing "@/env" only: tests get their client from tests/support/local-supabase.ts.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-placeholder",
    },
  },
});
