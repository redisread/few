import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  // 各项目共享一个本地 D1；邮箱夹具通过 Wrangler 写入，串行避免跨进程锁竞争。
  workers: 1,
  use: { baseURL: "http://localhost:5173", trace: "retain-on-failure" },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } },
    },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 } },
    },
  ],
  webServer: {
    command:
      process.env.FEW_E2E_DEV === "1"
        ? "corepack pnpm db:migrate:local && corepack pnpm dev --port 5173"
        : process.env.FEW_E2E_SKIP_BUILD === "1"
          ? "corepack pnpm db:migrate:local && corepack pnpm exec vite preview --host 127.0.0.1 --port 5173"
          : "corepack pnpm db:migrate:local && corepack pnpm exec vite build && corepack pnpm exec vite preview --host 127.0.0.1 --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: false,
  },
});
