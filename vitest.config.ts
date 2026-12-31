import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      remoteBindings: false,
      miniflare: {
        bindings: {
          EMAIL_TRANSPORT: "local",
          BETTER_AUTH_SECRET: "test-only-secret-for-isolated-workers-never-production",
          RESEND_API_KEY: "test-only-not-a-real-api-key",
          TEST_MIGRATIONS: await readD1Migrations("./packages/db/migrations"),
        },
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
  },
}));
