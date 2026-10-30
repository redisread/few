import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

for (const spec of [
  "@palette/db/schema",
  "../../../packages/db/src/schema",
  "../../web/src/server/auth",
]) {
  test(`mobile rejects server import: ${spec}`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "palette-mobile-boundary-"));
    try {
      for (const dir of ["apps/mobile/app", "apps/web/src/server", "packages/db/src"])
        mkdirSync(path.join(root, dir), { recursive: true });
      copyFileSync("scripts/check-architecture.mjs", path.join(root, "check.mjs"));
      writeFileSync(
        path.join(root, "apps/mobile/app/index.tsx"),
        `import { secret } from "${spec}";`,
      );
      writeFileSync(path.join(root, "packages/db/src/schema.ts"), "export const secret = 1;");
      writeFileSync(path.join(root, "apps/web/src/server/auth.ts"), "export const secret = 1;");
      const result = spawnSync(process.execPath, ["check.mjs"], { cwd: root, encoding: "utf8" });
      assert.notEqual(result.status, 0, "native imports must not reach server code");
      assert.match(result.stderr, /Server (package|code) reachable/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
