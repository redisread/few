import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { drizzle } from "drizzle-orm/d1";
import { authOptions } from "./auth-options";
import * as schema from "./db/schema/auth";

export function createAuth(env: Env) {
  const sendLink = async (to: string, url: string, action: string) => {
    if (new URL(url).origin !== new URL(env.APP_URL).origin) {
      throw new Error("认证邮件链接来源不可信");
    }
    await env.EMAIL.send({
      from: env.EMAIL_FROM,
      to,
      subject: `Palette 衣谱 · ${action}`,
      text: `请打开以下链接${action}：\n${url}\n\n如果不是你本人操作，请忽略此邮件。`,
    });
  };
  return betterAuth({
    ...authOptions,
    baseURL: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(env.APP_URL).origin],
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      provider: "sqlite",
      schema,
      transaction: false,
    }),
    emailAndPassword: {
      ...authOptions.emailAndPassword,
      sendResetPassword: ({ user, url }) => sendLink(user.email, url, "重置密码"),
    },
    emailVerification: {
      ...authOptions.emailVerification,
      sendVerificationEmail: ({ user, url }) => sendLink(user.email, url, "验证邮箱"),
    },
  });
}
