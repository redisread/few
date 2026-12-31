import { expectedOwnerHeader, mutationConflictCodes } from "@few/api/http";
import { scheduleJobs } from "@few/jobs/server";
import { logger } from "@few/observability/server";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { createAuth } from "./auth";
import { AssetUnavailable, RevisionConflict } from "./db/commit";
import { isDemoUser } from "./demo/identity";
import { resetDemoIfDue } from "./demo/reset";
import { type AppEnv, HttpError } from "./http";
import { assetsApi } from "./routes/assets";
import { outfitsApi } from "./routes/outfits";
import { profileApi } from "./routes/profile";
import { statsApi } from "./routes/stats";
import { trashApi } from "./routes/trash";
import { wardrobe } from "./routes/wardrobe";
import { collectAssets } from "./services/asset-gc";

export const app = new Hono<AppEnv>();
app.use("*", secureHeaders());
app.use("*", async (c, next) => {
  c.set("requestId", crypto.randomUUID());
  await next();
  c.header("X-Request-Id", c.get("requestId"));
});
app.get("/api/health", (c) => c.json({ status: "ok", service: "few" }));
app.route("/api/auth", profileApi);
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
  if (c.req.path === "/api/auth/sign-out" && response.ok) {
    const headers = new Headers(response.headers);
    headers.set("Clear-Site-Data", '"cache"');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  return response;
});
app.get("/api/me", async (c) => {
  const session = await createAuth(c.env).auth.api.getSession({
    headers: c.req.raw.headers,
    query: { disableCookieCache: true },
  });
  if (!session) return c.json({ error: "UNAUTHORIZED", message: "请先登录" }, 401);
  if (!session.user.emailVerified) {
    return c.json({ error: "EMAIL_UNVERIFIED", message: "请先验证邮箱" }, 403);
  }
  const expectedOwner = c.req.header(expectedOwnerHeader);
  if (expectedOwner !== undefined && expectedOwner !== session.user.id) {
    return c.json({ error: "UNAUTHORIZED", message: "当前账号已切换，请重新打开页面" }, 401);
  }
  return c.json({
    user: session.user,
    isDemo: isDemoUser(session.user.id),
    requestId: c.get("requestId"),
  });
});
app.route("/api/stats", statsApi);
app.route("/api/trash", trashApi);
app.route("/api/assets", assetsApi);
app.route("/api/outfits", outfitsApi);
app.route("/api", wardrobe);
app.notFound((c) =>
  c.json({ error: "NOT_FOUND", message: "接口不存在", requestId: c.get("requestId") }, 404),
);
app.onError((error, c) => {
  const requestId = c.get("requestId");
  if (error instanceof HttpError)
    return c.json({ message: error.message, requestId }, error.status);
  if (error instanceof RevisionConflict)
    return c.json({ code: mutationConflictCodes.revision, message: error.message, requestId }, 409);
  if (error instanceof AssetUnavailable)
    return c.json({ code: mutationConflictCodes.asset, message: error.message, requestId }, 409);
  logger.error("request_failed", { requestId, name: error.name });
  return c.json({ error: "INTERNAL_ERROR", message: "服务暂时不可用，请稍后重试", requestId }, 500);
});

export default {
  fetch: app.fetch,
  scheduled(_controller: ScheduledController, env: Env, context: ExecutionContext) {
    scheduleJobs(context, [() => resetDemoIfDue(env.DB), () => collectAssets(env)]);
  },
} satisfies ExportedHandler<Env>;
