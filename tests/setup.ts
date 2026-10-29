import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, vi } from "vitest";

beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("External network is disabled in tests"),
  );
});
afterEach(() => vi.restoreAllMocks());

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
