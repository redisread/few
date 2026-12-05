import { createAuthentication, expoAuthentication } from "@palette/auth/server";
import { logger } from "@palette/observability/server";
import { authOptions } from "./auth-options";
import { demoAuthPlugin } from "./demo/auth-plugin";
import { sendEmail } from "./services/email";

export function createAuth(env: Env) {
  const mailDelivery = { failed: false };
  const sendLink = async (to: string, url: string, action: string) => {
    if (new URL(url).origin !== new URL(env.APP_URL).origin) {
      throw new Error("认证邮件链接来源不可信");
    }
    try {
      await sendEmail(env, {
        from: env.EMAIL_FROM,
        to,
        subject: `Palette 衣谱 · ${action}`,
        text: `请打开以下链接${action}：\n${url}\n\n如果不是你本人操作，请忽略此邮件。`,
      });
    } catch (error) {
      mailDelivery.failed = true;
      logger.error("auth_email_failed");
      throw error;
    }
  };
  const auth = createAuthentication(env.DB, {
    ...authOptions,
    plugins: [expoAuthentication(), demoAuthPlugin(env)],
    baseURL: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(env.APP_URL).origin, "palette://"],
    emailAndPassword: {
      ...authOptions.emailAndPassword,
      sendResetPassword: ({ user, url }) => sendLink(user.email, url, "重置密码"),
    },
    emailVerification: {
      ...authOptions.emailVerification,
      sendVerificationEmail: ({ user, url }) => sendLink(user.email, url, "验证邮箱"),
    },
  });
  return { auth, mailDelivery };
}
