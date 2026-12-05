import { createReadStream } from "node:fs";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";

export const candidateOrigin = "https://127.0.0.1:5193";
const pages = new Map([
  ["/outfits", "outfit"],
  ["/account", "account"],
  ["/stats", "stats"],
  ["/trash", "trash"],
  ["/clearances", "clearances"],
]);
const legacyDetail = /^\/(items|outfits)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;
const mimeTypes = new Map([
  [".js", "text/javascript"],
  [".css", "text/css"],
  [".wasm", "application/wasm"],
  [".json", "application/json"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".woff2", "font/woff2"],
]);

export function candidateAddress(url) {
  if (url.pathname === "/login") {
    const callbackKeys = new Set(["verified", "reset", "error"]);
    return [...url.searchParams.keys()].every((key) => callbackKeys.has(key)) ? "shell" : null;
  }
  // Filters and paths without a direct NSH equivalent keep the existing Web handler.
  if (url.search) return null;
  if (url.pathname === "/") return "shell";
  const page = pages.get(url.pathname);
  if (page) return `/#${page}`;
  const match = legacyDetail.exec(url.pathname);
  return match ? `/#${match[1].toLowerCase() === "items" ? "item" : "outfit"}=${match[2]}` : null;
}

export async function candidateWeb(dist) {
  const root = await realpath(dist);
  const index = await readFile(resolve(root, "index.html"), "utf8");
  const manifest = 'href="manifest.webmanifest"';
  if (!index.includes("<head>") || !index.includes(manifest)) {
    throw new Error("NSH 候选包缺少预期的首页或安装配置。");
  }
  const html = index
    .replace('lang="en"', 'lang="zh-CN"')
    .replace("<head>", '<head>\n<meta name="palette-web-api" content="same-origin">')
    .replace(manifest, 'href="/manifest.webmanifest"')
    .replace(
      "</head>",
      '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=2">\n</head>',
    )
    .replace("connect-src 'self' http://localhost:5191 ws://localhost:5191", "connect-src 'self'");
  const entries = new Set(
    (await readdir(root)).filter(
      (name) => /^(?:app\.|nsh[.-]|browser\.)/.test(name) && !/\.(?:br|gz)$/.test(name),
    ),
  );
  if (!entries.size) throw new Error("NSH 候选包缺少运行时资源。");
  const host = new URL(candidateOrigin).host;
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval' blob: 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");

  return {
    name: "palette-nsh-https-candidate",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        async function handle() {
          const authority = req.headers[":authority"] ?? req.headers.host;
          if (authority !== host || !req.url?.startsWith("/") || req.url.startsWith("//")) {
            res.writeHead(403).end();
            return;
          }
          const url = new URL(req.url, candidateOrigin);
          if (url.origin !== candidateOrigin) {
            res.writeHead(403).end();
            return;
          }
          if (req.method !== "GET" && req.method !== "HEAD") {
            next();
            return;
          }
          const address = candidateAddress(url);
          if (address === "shell") {
            res.writeHead(200, {
              "Cache-Control": "no-store",
              "Content-Type": "text/html; charset=utf-8",
              "Content-Security-Policy": csp,
              "Referrer-Policy": "no-referrer",
              "X-Content-Type-Options": "nosniff",
            });
            res.end(req.method === "HEAD" ? undefined : html);
            return;
          }
          if (address) {
            res.writeHead(302, { Location: address, "Cache-Control": "no-store" }).end();
            return;
          }
          const path = decodeURIComponent(url.pathname);
          if (!entries.has(path.split("/")[1])) {
            next();
            return;
          }
          const file = await realpath(resolve(root, `.${path}`)).catch(() => null);
          if (!file?.startsWith(root + sep) || !(await stat(file)).isFile()) {
            res.writeHead(404).end();
            return;
          }
          res.writeHead(200, {
            "Content-Type": mimeTypes.get(extname(file)) ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
          });
          if (req.method === "HEAD") res.end();
          else await pipeline(createReadStream(file), res);
        }
        void handle().catch((error) => {
          if (res.headersSent) res.destroy();
          else next(error);
        });
      });
    },
  };
}
