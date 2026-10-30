import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() && !["node_modules", ".expo", "ios", "android", "dist"].includes(e.name)
      ? files(p)
      : e.isFile() && /\.tsx?$/.test(p)
        ? [p]
        : [];
  });
}
function imports(file) {
  return [
    ...fs
      .readFileSync(file, "utf8")
      .matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g),
  ].map((x) => x[1]);
}
for (const file of files("packages")) {
  for (const spec of imports(file)) {
    if (spec.startsWith("@/") || spec.startsWith("@shared/"))
      throw new Error(`Package uses application alias: ${file} -> ${spec}`);
    if (
      spec.startsWith(".") &&
      path.resolve(path.dirname(file), spec).startsWith(path.join(root, "apps"))
    ) {
      throw new Error(`Package imports application: ${file} -> ${spec}`);
    }
  }
}
const seen = new Set();
function visit(file) {
  file = path.resolve(file);
  if (seen.has(file)) return;
  seen.add(file);
  if (
    file.startsWith(path.join(root, "packages") + path.sep) &&
    !file.startsWith(path.join(root, "packages/api") + path.sep)
  )
    throw new Error(`Server package reachable from client: ${file}`);
  if (file.includes("/src/server/") || file.includes("/app/api/"))
    throw new Error(`Server code reachable from client: ${file}`);
  for (const spec of imports(file)) {
    if (spec.startsWith("@palette/") && !spec.startsWith("@palette/api/"))
      throw new Error(`Server package reachable from client: ${file} -> ${spec}`);
    let base;
    if (spec.startsWith(".")) base = path.resolve(path.dirname(file), spec);
    else if (spec.startsWith("@palette/api/"))
      base = path.join(root, "packages/api/src", spec.slice("@palette/api/".length));
    else if (spec.startsWith("@/")) base = path.join(root, "apps/web/src", spec.slice(2));
    else if (spec.startsWith("@shared/"))
      base = path.join(root, "apps/web/src/domain", spec.slice(8));
    else continue;
    const target = [base, base + ".ts", base + ".tsx", path.join(base, "index.ts")].find(
      (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
    );
    if (target && /\.tsx?$/.test(target)) visit(target);
  }
}
for (const file of [...files("apps/web"), ...files("apps/mobile")]) {
  if (!file.includes("/src/server/") && !file.includes("/app/api/")) visit(file);
}
console.log(
  `Architecture checked: ${seen.size} client modules; packages do not import applications.`,
);
