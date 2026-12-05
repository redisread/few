import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { DEMO_EMAIL, DEMO_USER_ID, isDemoUser } from "./identity";
import { resetDemoIfDue } from "./reset";

export function demoAuthPlugin(env: Env) {
  return {
    id: "palette-demo",
    endpoints: {
      signInDemo: createAuthEndpoint("/sign-in/demo", { method: "POST" }, async (ctx) => {
        if (ctx.headers?.get("origin") !== new URL(env.APP_URL).origin)
          throw new APIError("FORBIDDEN", { message: "请求来源不受信任" });
        const current = await getSessionFromCtx(ctx);
        if (current) {
          if (!isDemoUser(current.user.id))
            throw new APIError("CONFLICT", { message: "请先退出当前账号，再进入演示" });
          return ctx.json({ success: true });
        }
        await resetDemoIfDue(env.DB);
        const user = await ctx.context.internalAdapter.findUserById(DEMO_USER_ID);
        if (!user || user.email !== DEMO_EMAIL || !user.emailVerified)
          throw new APIError("SERVICE_UNAVAILABLE", { message: "演示账号暂时不可用" });
        const session = await ctx.context.internalAdapter.createSession(user.id);
        if (!session) throw new APIError("INTERNAL_SERVER_ERROR");
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ success: true });
      }),
    },
    hooks: {
      before: [
        {
          matcher: (ctx) =>
            !["/get-session", "/sign-out", "/sign-in/demo"].includes(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const email = ctx.body?.email ?? ctx.body?.newEmail;
            if (typeof email === "string" && email.trim().toLowerCase() === DEMO_EMAIL)
              throw new APIError("FORBIDDEN", {
                message: "演示账号请使用进入演示，账号设置不可修改",
              });
            const current = await getSessionFromCtx(ctx);
            if (current && isDemoUser(current.user.id))
              throw new APIError("FORBIDDEN", {
                message: "演示账号设置不可修改，请退出后使用个人账号",
              });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
