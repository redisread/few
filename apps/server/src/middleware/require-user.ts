import { expectedOwnerHeader } from "@few/api/http";
import { createMiddleware } from "hono/factory";
import { createAuth } from "../auth";
import { type AppEnv, HttpError } from "../http";
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const isSafeRead =
    ["GET", "HEAD"].includes(c.req.method) ||
    (c.req.method === "POST" && c.req.path === "/api/bootstrap");
  const session = await createAuth(c.env).auth.api.getSession({
    headers: c.req.raw.headers,
    ...(isSafeRead ? {} : { query: { disableCookieCache: true } }),
  });
  if (!session) return c.json({ message: "请先登录", requestId: c.get("requestId") }, 401);
  if (!session.user.emailVerified)
    return c.json({ message: "请先验证邮箱", requestId: c.get("requestId") }, 403);
  if (
    !["GET", "HEAD"].includes(c.req.method) &&
    c.req.header("origin") !== new URL(c.env.APP_URL).origin
  )
    throw new HttpError(403, "请求来源不受信任");
  const expectedOwner = c.req.header(expectedOwnerHeader);
  if (expectedOwner !== undefined && expectedOwner !== session.user.id) {
    return c.json(
      { message: "当前账号已切换，请重新打开页面", requestId: c.get("requestId") },
      401,
    );
  }
  c.set("userId", session.user.id);
  c.set("user", {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  });
  await next();
});
