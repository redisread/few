import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";

const backend = "http://localhost:5191";
const bind = new URL(localWebOrigin);
const mime = {
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".css": "text/css",
  ".html": "text/html",
  ".png": "image/png",
};
const cookiePrefix = "palette_nsh_";
const betterAuthName = /^better-auth\.[\w.-]+$/;
const apiPath =
  /^\/api\/(?:auth\/(?:get-session|sign-in\/email|sign-out)|bootstrap|items(?:\/[0-9a-f-]{36})?|assets(?:\/[0-9a-f-]{36}\/content)?)$/i;
const updateProfilePath = "/api/auth/update-user";
const sessionlessAuthPaths = new Set([
  "/api/auth/sign-up/email",
  "/api/auth/send-verification-email",
  "/api/auth/request-password-reset",
]);
const matchedMethods = new Map([
  ...Array.from(sessionlessAuthPaths, (path) => [path, ["POST"]]),
  ["/api/me", ["GET"]],
  ["/api/stats", ["GET"]],
  ["/api/scenes", ["GET", "POST"]],
  [updateProfilePath, ["POST"]],
]);

const itemDetailPath = /^\/api\/items\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

const outfitPath = /^\/api\/outfits(?:\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})?$/i;

const outfitActionPath =
  /^\/api\/outfits\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(favorite|copy|delete)$/i;

const lifecycleRead =
  /^\/api\/(?:clearances|trash\/batches|items\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(?:impact|type-change)|trash\/(?:item|outfit|batch)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/preview)$/i;
const lifecycleWrite =
  /^\/api\/(?:items\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(?:clearance(?:\/restore)?|delete)|trash\/(?:item|outfit|batch)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/restore)$/i;

function allowedMethod(method, path) {
  const methods = matchedMethods.get(path);
  if (methods) return methods.includes(method);
  if (itemDetailPath.test(path)) return method === "GET" || method === "PATCH";
  if (lifecycleRead.test(path)) return method === "GET";
  if (lifecycleWrite.test(path) || outfitActionPath.test(path)) return method === "POST";
  if (outfitPath.test(path)) {
    return method === "GET" || (path === "/api/outfits" ? method === "POST" : method === "PATCH");
  }
  return method === "GET" || method === "POST" || method === "PUT";
}

export async function serveWeb(dist) {
  const root = resolve(dist);
  if (!(await stat(resolve(root, "index.html"))).isFile())
    throw new Error("Missing NSH Web bundle");

  async function handle(req, res) {
    if (req.headers.host !== bind.host) return res.writeHead(403).end();
    const url = new URL(req.url, localWebOrigin);
    if (url.origin !== localWebOrigin) return res.writeHead(403).end();

    if (url.pathname.startsWith(`${localApiPrefix}/`)) {
      const path = url.pathname.slice(localApiPrefix.length);
      if (
        !matchedMethods.has(path) &&
        ![apiPath, outfitPath, outfitActionPath, lifecycleRead, lifecycleWrite].some((route) =>
          route.test(path),
        )
      ) {
        return res.writeHead(404).end();
      }
      const site = req.headers["sec-fetch-site"];
      if (
        (req.headers.origin && req.headers.origin !== localWebOrigin) ||
        (site && site !== "same-origin" && site !== "none") ||
        (req.method !== "GET" && req.headers.origin !== localWebOrigin)
      ) {
        return res.writeHead(403).end();
      }
      if (!allowedMethod(req.method, path)) {
        return res.writeHead(405).end();
      }
      const headers = new Headers({ Origin: backend });
      if (req.headers["content-type"]) headers.set("Content-Type", req.headers["content-type"]);
      const expectedOwner = req.headers["x-palette-expected-owner"];
      if (typeof expectedOwner === "string") headers.set("X-Palette-Expected-Owner", expectedOwner);
      const cookiesFromBrowser = (req.headers.cookie ?? "").split(";").flatMap((segment) => {
        const cookie = segment.trim();
        if (!cookie.startsWith(cookiePrefix)) return [];
        const upstream = cookie.slice(cookiePrefix.length);
        return betterAuthName.test(upstream.slice(0, upstream.indexOf("="))) ? [upstream] : [];
      });
      if (!sessionlessAuthPaths.has(path) && cookiesFromBrowser.length) {
        headers.set("Cookie", cookiesFromBrowser.join("; "));
      }
      const reply = await fetch(backend + path + url.search, {
        method: req.method,
        headers,
        body: req.method === "GET" ? undefined : req,
        duplex: "half",
        redirect: "manual",
      });
      if (reply.status >= 300 && reply.status < 400) return res.writeHead(502).end();
      // 保存名称不会改变会话。迟到的资料响应不能覆盖另一个标签页的登录。
      const cookies =
        path === updateProfilePath || sessionlessAuthPaths.has(path)
          ? []
          : reply.headers.getSetCookie();
      const discardAuthBody =
        reply.ok && path.startsWith("/api/auth/") && path !== "/api/auth/get-session";
      let sessionBody;
      if (reply.ok && path === "/api/auth/get-session") {
        const session = await reply.json();
        if (
          session !== null &&
          (typeof session?.user?.id !== "string" || typeof session.user.emailVerified !== "boolean")
        ) {
          return res.writeHead(502).end();
        }
        sessionBody =
          session === null
            ? null
            : {
                user: { id: session.user.id, emailVerified: session.user.emailVerified },
              };
      } else if (discardAuthBody) {
        await reply.body?.cancel();
      }
      if (cookies.some((cookie) => /;\s*domain\s*=/i.test(cookie))) {
        await reply.body?.cancel();
        return res.writeHead(502).end();
      }
      const scopedCookies = cookies.flatMap((cookie) => {
        if (!betterAuthName.test(cookie.slice(0, cookie.indexOf("=")))) return [];
        const attributes = cookie.split(";").filter((part) => !/^\s*path\s*=/i.test(part));
        return [`${cookiePrefix}${attributes.join(";")}; Path=${localApiPrefix}/`];
      });
      if (scopedCookies.length) res.setHeader("Set-Cookie", scopedCookies);
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Cache-Control", "no-store");
      const type = reply.headers.get("content-type");
      if (type) res.setHeader("Content-Type", type);
      res.writeHead(discardAuthBody ? 204 : reply.status);
      if (sessionBody !== undefined) res.end(JSON.stringify(sessionBody));
      else if (discardAuthBody) res.end();
      else if (reply.body) await pipeline(Readable.fromWeb(reply.body), res);
      else res.end();
      return;
    }

    if (req.method !== "GET") return res.writeHead(405).end();
    const path = resolve(
      root,
      `.${decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)}`,
    );
    if (!path.startsWith(root + sep)) return res.writeHead(404).end();
    if (!(await stat(path).catch(() => null))?.isFile()) return res.writeHead(404).end();
    res.setHeader("Content-Type", mime[extname(path)] ?? "application/octet-stream");
    await pipeline(createReadStream(path), res);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(bind.port), bind.hostname, resolve);
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serveWeb(process.argv[2]);
  console.log(localWebOrigin);
}
