// 显式联网验收；不属于默认离线工具链测试。访问 npm registry，不调用产品提供商。
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { supportedCorepackVersions } from "./toolchain.mjs";

for (const version of supportedCorepackVersions) {
  test(`Corepack ${version}：首次下载、缓存离线使用、错误哈希拒绝`, { timeout: 180_000 }, (t) => {
    const root = mkdtempSync(join(tmpdir(), "palette-corepack-download-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const source = new URL("../", import.meta.url);
    cpSync(new URL("scripts/", source), join(root, "scripts"), { recursive: true });
    for (const file of ["package.json", ".node-version", ".corepack-version"])
      cpSync(new URL(file, source), join(root, file));
    const home = join(root, "cache");
    mkdirSync(home);
    const run = (extraEnv = {}) =>
      spawnSync(
        "npm",
        [
          "exec",
          "--yes",
          `--package=corepack@${version}`,
          "--",
          process.execPath,
          join(root, "scripts/run-toolchain.mjs"),
          "check",
        ],
        {
          cwd: root,
          encoding: "utf8",
          timeout: 150_000,
          env: { ...process.env, COREPACK_HOME: home, COREPACK_ENABLE_NETWORK: "1", ...extraEnv },
        },
      );
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, new RegExp(`Corepack ${version.replaceAll(".", "\\.")}`));
    const cached = run({ COREPACK_ENABLE_NETWORK: "0", npm_config_offline: "true" });
    assert.equal(cached.status, 0, cached.stderr);
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    manifest.packageManager = manifest.packageManager.replace(
      /sha512\.[a-f0-9]+$/,
      `sha512.${"0".repeat(128)}`,
    );
    writeFileSync(join(root, "package.json"), JSON.stringify(manifest));
    const bad = run({ COREPACK_HOME: join(root, "bad-cache") });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /Mismatch hashes/);
  });
}
