import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

for (const spec of [
  "@palette/db/schema",
  "../../../packages/db/src/schema",
  "../../worker/src/auth",
]) {
  test(`mobile rejects server import: ${spec}`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "palette-mobile-boundary-"));
    try {
      for (const dir of ["apps/mobile/app", "apps/web", "apps/worker/src", "packages/db/src"])
        mkdirSync(path.join(root, dir), { recursive: true });
      copyFileSync("scripts/check-architecture.mjs", path.join(root, "check.mjs"));
      writeFileSync(
        path.join(root, "apps/mobile/app/index.tsx"),
        `import { secret } from "${spec}";`,
      );
      writeFileSync(path.join(root, "packages/db/src/schema.ts"), "export const secret = 1;");
      writeFileSync(path.join(root, "apps/worker/src/auth.ts"), "export const secret = 1;");
      const result = spawnSync(process.execPath, ["check.mjs"], { cwd: root, encoding: "utf8" });
      assert.notEqual(result.status, 0, "native imports must not reach server code");
      assert.match(result.stderr, /Server (package|code) reachable/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

for (const [spec, error] of [
  ["../../worker/src/auth.js", /Server code reachable from client/],
  ["@palette/db/schema", /Server package reachable from client/],
]) {
  test(`NSH rejects a server import through a JavaScript dependency: ${spec}`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "palette-nsh-boundary-"));
    try {
      for (const dir of [
        "apps/client/src",
        "apps/mobile",
        "apps/web",
        "apps/worker/src",
        "packages/db/src",
      ])
        mkdirSync(path.join(root, dir), { recursive: true });
      copyFileSync("scripts/check-architecture.mjs", path.join(root, "check.mjs"));
      writeFileSync(path.join(root, "apps/client/App.tsx"), 'import "./src/bridge.js";');
      writeFileSync(path.join(root, "apps/client/src/bridge.d.ts"), "export {};");
      writeFileSync(path.join(root, "apps/client/src/bridge.js"), `import "${spec}";`);
      writeFileSync(path.join(root, "apps/worker/src/auth.ts"), "export {};");
      writeFileSync(path.join(root, "packages/db/src/schema.ts"), "export {};");
      const result = spawnSync(process.execPath, ["check.mjs"], { cwd: root, encoding: "utf8" });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, error);
      assert.match(result.stderr, /bridge\.js/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
