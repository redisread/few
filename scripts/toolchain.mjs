import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 扩展此名单前运行 toolchain-download.test.mjs 的真实下载/缓存/错误哈希验证。
export const supportedCorepackVersions = ["0.35.0", "0.36.0"];
const root = new URL("../", import.meta.url);
const cwd = fileURLToPath(root);
const read = (name) => readFileSync(new URL(name, root), "utf8").trim();

function validateNode(manifest, exact) {
  const actual = process.versions.node;
  const baseline = read(".node-version");
  // 安装依赖前运行，只支持本仓库明确使用的 >=x.y.z <major 区间；不静默猜测其他语法。
  const range = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/.exec(manifest.engines.node);
  if (!range) throw new Error("engines.node 必须使用 >=x.y.z <major 区间");
  const parts = actual.split(".").map(Number);
  const minimum = range.slice(1, 4).map(Number);
  const comparison = parts.findIndex((part, index) => part !== minimum[index]);
  const aboveMinimum = comparison === -1 || parts[comparison] > minimum[comparison];
  if (!/^\d+\.\d+\.\d+$/.test(actual) || !aboveMinimum || parts[0] >= Number(range[4])) {
    throw new Error(`Node 应满足 ${manifest.engines.node}，实际为 ${actual}`);
  }
  if (exact && actual !== baseline) {
    throw new Error(`CI/部署 Node 应为 ${baseline}，实际为 ${actual}`);
  }
}

export function runToolchain(input) {
  const bootstrapped = input[0] === "--bootstrapped";
  const args = bootstrapped ? input.slice(1) : input;
  const [mode, ...command] = args;
  if (
    !["check", "pnpm", "build", "deploy"].includes(mode) ||
    (mode === "pnpm" ? command.length === 0 : command.length !== 0)
  ) {
    throw new Error("用法：node scripts/run-toolchain.mjs check|build|deploy|pnpm <参数…>");
  }
  const manifest = JSON.parse(read("package.json"));
  const pnpmVersion = /^pnpm@(\d+\.\d+\.\d+)\+sha512\.[a-f0-9]{128}$/.exec(
    manifest.packageManager,
  )?.[1];
  if (!pnpmVersion) throw new Error("packageManager 必须固定 pnpm 版本与 SHA-512 哈希");
  const exact = mode === "build" || mode === "deploy" || ["1", "true"].includes(process.env.CI);
  validateNode(manifest, exact);
  const env = {
    ...process.env,
    COREPACK_DEFAULT_TO_LATEST: "0",
    COREPACK_ENABLE_PROJECT_SPEC: "1",
  };
  if (exact) env.CI = "true";
  const invoke = (bin, argv, capture = false) =>
    spawnSync(bin, argv, {
      cwd,
      env,
      encoding: "utf8",
      stdio: capture ? "pipe" : "inherit",
    });
  const probe = invoke("corepack", ["--version"], true);
  const corepackVersion = probe.status === 0 ? probe.stdout.trim() : undefined;
  if (!supportedCorepackVersions.includes(corepackVersion)) {
    if (bootstrapped)
      throw new Error("备用 Corepack 引导失败，请检查 npm/PATH；不会重复下载或修改全局工具");
    const fallback = read(".corepack-version");
    if (!supportedCorepackVersions.includes(fallback))
      throw new Error("备用 Corepack 不在已验证版本名单中");
    console.log(`Corepack ${corepackVersion || "缺失"} 未验证，临时使用 ${fallback}`);
    const result = invoke("npm", [
      "exec",
      "--yes",
      `--package=corepack@${fallback}`,
      "--",
      process.execPath,
      fileURLToPath(new URL("run-toolchain.mjs", import.meta.url)),
      "--bootstrapped",
      ...args,
    ]);
    if (result.error) throw new Error("无法启动 npm；请安装包含 npm 的 Node，再重试工具链入口");
    return result.status ?? 1;
  }
  const version = invoke("corepack", ["pnpm", "--version"], true);
  if (version.status !== 0) {
    // 保留 Corepack 的哈希/网络错误，不用备用版本掩盖失败。
    if (version.stderr) process.stderr.write(version.stderr);
    throw new Error("Corepack 无法验证或启动项目 pnpm");
  }
  if (version.stdout.trim() !== pnpmVersion)
    throw new Error(`pnpm 版本应为 ${pnpmVersion}，实际为 ${version.stdout.trim()}`);
  console.log(
    `工具链通过：Node ${process.versions.node} / Corepack ${corepackVersion} / pnpm ${pnpmVersion}`,
  );
  const commands = {
    check: [],
    pnpm: [command],
    build: [["install", "--frozen-lockfile"], ["check"], ["audit", "--audit-level=high"]],
    deploy: [["db:migrate:remote"], ["deploy:artifact"]],
  };
  for (const argv of commands[mode]) {
    const result = invoke("corepack", ["pnpm", ...argv]);
    if (result.error) throw result.error;
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}
