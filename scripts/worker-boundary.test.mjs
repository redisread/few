import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

test("Wrangler loads the Worker app and Web contains only client source", () => {
  const { main } = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  assert.match(main, /^apps\/worker\//);
  assert.ok(existsSync(main));
  for (const legacy of ["apps/web/src/server", "apps/web/app/api"]) {
    assert.ok(!existsSync(legacy), `Move ${legacy} to the Worker`);
  }
});

const worker = "apps/worker/src/index.ts";
const web = "apps/web/src/view.ts";
const mobile = "apps/mobile/app/index.ts";
const rule = "packages/domain/src/outfit-rules.ts";
const sharedImport = 'export { rule } from "@palette/domain/outfit-rules";';
const fixtures = [
  [
    "Worker and clients share pure product rules",
    { [worker]: sharedImport, [web]: sharedImport, [mobile]: sharedImport },
    undefined,
  ],
  [
    "Worker importing Web through a helper",
    {
      [worker]: 'import "../../../bridge";',
      "bridge.ts": 'export * from "./apps/web/src/view";',
    },
    /Worker.*application/,
  ],
  [
    "Worker importing Web through an alias",
    { [worker]: 'import "@/view";' },
    /Worker.*application/,
  ],
  [
    "Web dynamically importing Worker",
    { [web]: 'import("../../worker/src/index");' },
    /Server code reachable/,
  ],
  [
    "mobile importing Worker by package name",
    { [mobile]: 'import "@palette/worker/src/index";' },
    /Server code reachable/,
  ],
  [
    "domain importing a server package",
    { [web]: sharedImport, [rule]: 'import "@palette/db/schema";' },
    /Server package reachable/,
  ],
  ["server subtree returning to Web", { "apps/web/app/api/items.ts": "" }, /apps\/web\/app\/api/],
];

for (const [name, overrides, error] of fixtures) {
  test(name, (t) => {
    const root = mkdtempSync(path.resolve(".worker-boundary-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const [file, source] of Object.entries({
      [worker]: "",
      [mobile]: "",
      [web]: "",
      [rule]: "export const rule = 1;",
      ...overrides,
    })) {
      mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, file), source);
    }
    const result = spawnSync(process.execPath, [path.resolve("scripts/check-architecture.mjs")], {
      cwd: root,
      encoding: "utf8",
    });
    if (error) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, error);
    } else {
      assert.equal(result.status, 0, result.stderr);
    }
  });
}
