import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { SourceTextModule } from "node:vm";
import { candidateOrigin } from "../scripts/https-candidate.mjs";

const [directory] = process.argv.slice(2);
assert.ok(directory, "pass the unpacked NSH Web bundle");
const root = resolve(directory);
const mimeTypes = new Map([
  [".js", "text/javascript"],
  [".css", "text/css"],
  [".wasm", "application/wasm"],
  [".bin", "application/octet-stream"],
]);
const paths = await readdir(root, { withFileTypes: true, recursive: true });
const assets = new Map();
for (const entry of paths) {
  const contentType = mimeTypes.get(extname(entry.name));
  if (!entry.isFile() || !contentType) continue;
  const file = resolve(entry.parentPath, entry.name);
  const path = `/${relative(root, file).split(sep).map(encodeURIComponent).join("/")}`;
  assets.set(path, { file, contentType });
}
assert.ok(assets.size > 0, "the package contains runtime assets");

let dependencyCount = 0;
const results = await Promise.allSettled(
  [...assets].map(async ([path, { file, contentType }]) => {
    const url = new URL(path, candidateOrigin);
    const [local, response] = await Promise.all([
      readFile(file),
      fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) }),
    ]);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), contentType, path);
    const served = Buffer.from(await response.arrayBuffer());
    assert.ok(served.equals(local), `${path}: served bytes differ from the package`);
    if (contentType !== "text/javascript") return;

    const module = new SourceTextModule(served.toString("utf8"), { identifier: path });
    for (const { specifier } of module.moduleRequests) {
      // Bare imports are provided by NSH's browser import map.
      if (!specifier.startsWith(".") && !specifier.startsWith("/")) continue;
      const dependency = new URL(specifier, url);
      assert.equal(dependency.origin, candidateOrigin, `${path}: ${specifier}`);
      assert.ok(
        assets.has(dependency.pathname),
        `${path}: missing bundled dependency ${specifier}`,
      );
      dependencyCount += 1;
    }
  }),
);
const failures = results.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
if (failures.length)
  throw new AggregateError(failures, "NSH HTTPS package asset verification failed");
assert.ok(dependencyCount > 0, "runtime modules contain local dependencies");
console.log(
  `HTTPS 候选资源：${assets.size} 个文件的响应字节和类型、${dependencyCount} 条本地模块依赖通过`,
);
