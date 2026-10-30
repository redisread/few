import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const source = new URL("../", import.meta.url);
function fixture(t, { corepack = "0.36.0", engine, baseline, fallbackVersion = "0.35.0" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "palette-toolchain-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL("scripts/", source), join(root, "scripts"), { recursive: true });
  const manifest = JSON.parse(readFileSync(new URL("package.json", source), "utf8"));
  if (engine) manifest.engines.node = engine;
  writeFileSync(join(root, "package.json"), JSON.stringify(manifest));
  writeFileSync(join(root, ".node-version"), baseline || process.versions.node);
  writeFileSync(join(root, ".corepack-version"), "0.35.0");
  const bin = join(root, "bin");
  const fallback = join(root, "fallback");
  mkdirSync(bin);
  mkdirSync(fallback);
  for (const dir of [bin, fallback])
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "commonjs" }));
  const executable = (dir, name, code) =>
    writeFileSync(join(dir, name), `#!${process.execPath}\n${code}`, { mode: 0o755 });
  const fakeCorepack = (version) => `
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.TRACE, JSON.stringify(['corepack', ${JSON.stringify(version)}, ...args])+'\\n');
if (args[0] === '--version') console.log(${JSON.stringify(version)});
else if (args[1] === '--version') console.log(process.env.FAKE_PNPM || '12.15.0');
else if (args.includes(process.env.FAIL_COMMAND)) process.exit(7);
`;
  if (corepack) executable(bin, "corepack", fakeCorepack(corepack));
  executable(fallback, "corepack", fakeCorepack(fallbackVersion));
  executable(
    bin,
    "npm",
    `
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.TRACE, JSON.stringify(['npm', ...args])+'\\n');
if (process.env.FAIL_NPM) process.exit(23);
const command = args.slice(args.indexOf('--')+1);
const result = spawnSync(command[0], command.slice(1), {stdio:'inherit', env:{...process.env, PATH:${JSON.stringify(fallback)} }});
process.exit(result.status ?? 1);
`,
  );
  const trace = join(root, "trace");
  const run = (args = ["check"], env = {}) =>
    spawnSync(process.execPath, [join(root, "scripts/run-toolchain.mjs"), ...args], {
      cwd: tmpdir(),
      encoding: "utf8",
      env: { ...process.env, CI: "", PATH: bin, TRACE: trace, ...env },
    });
  const calls = () => readFileSync(trace, "utf8").trim().split("\n").map(JSON.parse);
  return { root, run, calls };
}

test("兼容 Corepack 直接使用，命令参数保持原样", (t) => {
  const f = fixture(t);
  const result = f.run(["pnpm", "exec", "example", "with spaces", "$(literal)"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(f.calls().at(-1), [
    "corepack",
    "0.36.0",
    "pnpm",
    "exec",
    "example",
    "with spaces",
    "$(literal)",
  ]);
  assert.ok(!f.calls().some(([name]) => name === "npm"));
});
for (const corepack of [null, "9.0.0"]) {
  test(`Corepack ${corepack || "缺失"} 仅引导固定备用版`, (t) => {
    const f = fixture(t, { corepack });
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    const bootstrap = f.calls().filter(([name]) => name === "npm");
    assert.equal(bootstrap.length, 1);
    assert.ok(bootstrap[0].includes("--package=corepack@0.35.0"));
    assert.ok(!bootstrap[0].includes("-g"));
  });
}
test("本地允许 engines 范围内非基线 Node，CI 拒绝", (t) => {
  const f = fixture(t, { baseline: "24.0.0" });
  assert.equal(f.run().status, 0);
  const result = f.run(["check"], { CI: "true" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Node.*24.0.0/);
});
test("范围外 Node 在引导或下载前被拒绝", (t) => {
  const f = fixture(t, { engine: ">=99.0.0 <100" });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Node/);
  assert.throws(f.calls, /ENOENT/);
});
test("pnpm 版本不匹配时不执行后续命令", (t) => {
  const f = fixture(t);
  const result = f.run(["pnpm", "install"], { FAKE_PNPM: "99.0.0" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /pnpm/);
  assert.ok(!f.calls().some((args) => args.includes("install")));
});
test("build 冻结安装、检查、审计顺序，失败立即停止", (t) => {
  const f = fixture(t);
  const result = f.run(["build"], { FAIL_COMMAND: "check" });
  assert.equal(result.status, 7);
  const commands = f.calls().filter((args) => args[2] === "pnpm" && args[3] !== "--version");
  assert.deepEqual(
    commands.map((args) => args.slice(3)),
    [["install", "--frozen-lockfile"], ["check"]],
  );
});
test("deploy 强制基线 Node，且迁移失败不上传", (t) => {
  const f = fixture(t);
  const result = f.run(["deploy"], { FAIL_COMMAND: "db:migrate:remote" });
  assert.equal(result.status, 7);
  assert.ok(!f.calls().some((args) => args.includes("deploy:artifact")));
  const other = fixture(t, { baseline: "24.0.0" });
  assert.notEqual(other.run(["deploy"]).status, 0);
});
test("无效命令与无效哈希声明不引导或执行", (t) => {
  const f = fixture(t);
  assert.notEqual(f.run(["unknown"]).status, 0);
  const path = join(f.root, "package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  manifest.packageManager = "pnpm@12.15.0";
  writeFileSync(path, JSON.stringify(manifest));
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SHA-512/);
  assert.throws(f.calls, /ENOENT/);
});

test("备用引导不兼容时停止，不无限重试", (t) => {
  const f = fixture(t, { corepack: null, fallbackVersion: "9.0.0" });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /备用 Corepack 引导失败/);
  assert.equal(f.calls().filter(([name]) => name === "npm").length, 1);
});
test("npm 缺失时给出恢复指引，下载失败保留退出码", (t) => {
  const f = fixture(t, { corepack: null });
  assert.equal(f.run(["check"], { FAIL_NPM: "1" }).status, 23);
  rmSync(join(f.root, "bin/npm"));
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /无法启动 npm/);
});
