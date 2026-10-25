import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { createAuth } from "./auth";

const app = new Hono<{ Bindings: Env }>();
app.use("*", secureHeaders());
app.get("/api/health", (c) => c.json({ status: "ok", service: "palette" }));
app.all("/api/auth/*", async (c) => {
  const { auth, mailDelivery } = createAuth(c.env);
  const response = await auth.handler(c.req.raw);
  // 找回密码始终保持同一公开结果，避免通过邮件故障探测账户是否存在。
  if (mailDelivery.failed && !c.req.path.endsWith("/request-password-reset")) {
    return c.json(
      { code: "MAIL_DELIVERY_FAILED", message: "邮件暂时未能发送，请稍后重新发送验证邮件" },
      503,
    );
  }
  return response;
});
app.get("/api/me", async (c) => {
  const session = await createAuth(c.env).auth.api.getSession({ headers: c.req.raw.headers });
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
