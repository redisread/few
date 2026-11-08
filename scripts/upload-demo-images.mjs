import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const images = JSON.parse(
  readFileSync(new URL("../apps/web/src/server/demo/images.json", import.meta.url), "utf8"),
);
const mode = process.argv[2];
if (!["--local", "--remote", "--check"].includes(mode)) {
  throw new Error("显式选择 --local、--remote 或 --check；远程目标为 palette-images。");
}
if (images.length !== 24) throw new Error("演示清单必须包含24件衣物");
for (const image of images) {
  const path = `design/demo-images/${image.itemKey}.jpg`;
  const bytes = readFileSync(new URL(`../${path}`, import.meta.url));
  if (
    bytes.length !== image.byteSize ||
    createHash("sha256").update(bytes).digest("hex") !== image.sha256
  ) {
    throw new Error(`素材与清单不符：${path}`);
  }
}
if (mode !== "--check") {
  for (const image of images) {
    const result = spawnSync(
      process.execPath,
      [
        "scripts/run-toolchain.mjs",
        "pnpm",
        "exec",
        "wrangler",
        "r2",
        "object",
        "put",
        `palette-images/${image.objectKey}`,
        "--file",
        `design/demo-images/${image.itemKey}.jpg`,
        "--content-type",
        "image/jpeg",
        "--config",
        "wrangler.jsonc",
        "--env",
        "production",
        mode,
      ],
      { cwd: root, stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error(`上传失败：${image.itemKey}`);
  }
}
console.log(`已验证24张演示图${mode === "--check" ? "" : `并上传至${mode}`}。`);
