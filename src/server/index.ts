import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { createAuth } from "./auth";

const app = new Hono<{ Bindings: Env }>();
app.use("*", secureHeaders());
app.get("/api/health", (c) => c.json({ status: "ok", service: "palette" }));
app.all("/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw));
app.get("/api/me", async (c) => {
  const session = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "UNAUTHORIZED", message: "请先登录" }, 401);
  if (!session.user.emailVerified) {
    return c.json({ error: "EMAIL_UNVERIFIED", message: "请先验证邮箱" }, 403);
  }
  return c.json({ user: session.user });
});
app.notFound((c) => c.json({ error: "NOT_FOUND", message: "接口不存在" }, 404));
app.onError((error, c) => {
  const requestId = crypto.randomUUID();
  console.error(JSON.stringify({ event: "request_failed", requestId, name: error.name }));
  return c.json({ error: "INTERNAL_ERROR", message: "服务暂时不可用，请稍后重试", requestId }, 500);
});

export default app;
