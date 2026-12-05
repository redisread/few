import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourceFile = /\.[cm]?[jt]sx?$/;
const clientPackages = new Set(["api", "domain"]);
const appNames = new Set(fs.readdirSync("apps"));

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() &&
      !["node_modules", ".expo", ".wrangler", "ios", "android", "dist"].includes(e.name)
      ? files(p)
      : e.isFile() && sourceFile.test(p)
        ? [p]
        : [];
  });
}
function imports(file) {
  return [
    ...fs
      .readFileSync(file, "utf8")
      .matchAll(/(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)["']([^"']+)["']/g),
  ].map((x) => x[1]);
}

function localPath(file, spec) {
  if (spec.startsWith(".")) return path.resolve(path.dirname(file), spec);
  if (spec.startsWith("@/")) return path.resolve("apps/web/src", spec.slice(2));
  if (spec.startsWith("@palette/")) {
    const [, name, ...parts] = spec.split("/");
    return appNames.has(name)
      ? path.resolve("apps", name, ...parts)
      : path.resolve("packages", name, "src", ...parts);
  }
}

const jsExtensions = [".ts", ".tsx", ".d.ts", ".js", ".jsx"];
const substitutions = new Map([
  [".js", jsExtensions],
  [".jsx", jsExtensions],
  [".mjs", [".mts", ".d.mts", ".mjs"]],
  [".cjs", [".cts", ".d.cts", ".cjs"]],
]);
const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile();

function* resolvedSources(base) {
  const ext = path.extname(base);
  const extensions = substitutions.get(ext);
  const candidates = extensions
    ? extensions.map((suffix) => base.slice(0, -ext.length) + suffix)
    : [
        base,
        ...[base, path.join(base, "index")].flatMap((stem) =>
          jsExtensions.map((suffix) => stem + suffix),
        ),
      ];
  const source = candidates.find(isFile);
  if (source && sourceFile.test(source)) yield source;
  // A declaration or TypeScript sibling can coexist with the JavaScript loaded at runtime.
  if (extensions && base !== source && isFile(base)) yield base;
}

for (const legacy of ["apps/web/src/server", "apps/web/app/api"]) {
  if (fs.existsSync(legacy)) throw new Error(`Backend belongs in apps/worker: ${legacy}`);
}
for (const file of files("packages")) {
  for (const spec of imports(file)) {
    const base = localPath(file, spec);
    if (spec.startsWith("@shared/") || base?.startsWith(path.resolve("apps") + path.sep)) {
      throw new Error(`Package imports application: ${file} -> ${spec}`);
    }
  }
}

function checkImports(entries, runtime) {
  const seen = new Set();
  function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    for (const spec of imports(file)) {
      const base = localPath(file, spec);
      if (!base) continue;
      const [area, owner] = path.relative(root, base).split(path.sep);
      if (runtime === "worker" && area === "apps" && owner !== "worker")
        throw new Error(`Worker imports client application: ${file} -> ${spec}`);
      if (runtime === "client" && area === "apps" && owner === "worker")
        throw new Error(`Server code reachable from client: ${file} -> ${spec}`);
      if (runtime === "client" && area === "packages" && !clientPackages.has(owner))
        throw new Error(`Server package reachable from client: ${file} -> ${spec}`);
      for (const target of resolvedSources(base)) visit(target);
    }
  }
  for (const file of entries) visit(path.resolve(file));
  return seen.size;
}

const nshEntry = "apps/client/App.tsx";
const clientEntries = [...files("apps/web"), ...files("apps/mobile")];
if (isFile(nshEntry)) clientEntries.push(nshEntry);
const clientCount = checkImports(clientEntries, "client");
const workerCount = checkImports(files("apps/worker/src"), "worker");
console.log(`Architecture checked: ${clientCount} client modules, ${workerCount} Worker modules.`);
