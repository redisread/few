import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function validateVersions(actual, expected) {
  for (const name of ["node", "corepack", "pnpm"]) {
    if (actual[name] !== expected[name]) {
      throw new Error(`${name} 版本应为 ${expected[name]}，实际为 ${actual[name] || "缺失"}`);
    }
  }
}

export function checkToolchain() {
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  const expected = {
    node: readFileSync(new URL(".node-version", root), "utf8").trim(),
    corepack: readFileSync(new URL(".corepack-version", root), "utf8").trim(),
    pnpm: manifest.packageManager.match(/^pnpm@([^+]+)\+sha512\.[a-f0-9]{128}$/)?.[1],
  };
  if (!expected.pnpm) throw new Error("packageManager 必须固定 pnpm 版本与 SHA-512 哈希");
  const cwd = fileURLToPath(root);
  const run = (args) =>
    execFileSync("corepack", args, {
      cwd,
      encoding: "utf8",
      env: { ...process.env, COREPACK_DEFAULT_TO_LATEST: "0" },
    }).trim();
  // 先校验 Node/Corepack，再允许 Corepack 下载项目声明的 pnpm。
  const actual = { node: process.versions.node, corepack: run(["--version"]), pnpm: expected.pnpm };
  validateVersions(actual, expected);
  actual.pnpm = run(["pnpm", "--version"]);
  validateVersions(actual, expected);
  console.log(
    `工具链通过：Node ${actual.node} / Corepack ${actual.corepack} / pnpm ${actual.pnpm}`,
  );
}
