import { execFileSync } from "node:child_process";

export default function setup() {
  // 仅清理本机测试限流记录，应用配置和生产限流不变。
  execFileSync(
    "corepack",
    [
      "pnpm",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--command",
      "DELETE FROM rate_limit",
    ],
    { stdio: "pipe" },
  );
}
