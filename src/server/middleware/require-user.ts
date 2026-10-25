import { createMiddleware } from "hono/factory";
import { createAuth } from "../auth";
import { type AppEnv, HttpError } from "../http";
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const session = await createAuth(c.env).auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ message: "请先登录", requestId: c.get("requestId") }, 401);
  if (!session.user.emailVerified)
    return c.json({ message: "请先验证邮箱", requestId: c.get("requestId") }, 403);
  if (
    !["GET", "HEAD"].includes(c.req.method) &&
    c.req.header("origin") !== new URL(c.env.APP_URL).origin
  )
    throw new HttpError(403, "请求来源不受信任");
  c.set("userId", session.user.id);
  await next();
});
