import { createAuthClient } from "better-auth/react";
import { clearApiCache } from "./http";
import { announceSessionChange } from "./session-cache";
export const authClient = createAuthClient({
  fetchOptions: {
    onRequest: () => {
      clearApiCache();
    },
    onSuccess: ({ request }) => {
      if (/\/(sign-in|sign-out|sign-up|delete-user)(\/|$)/.test(String(request.url)))
        announceSessionChange();
    },
  },
});
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "邮箱或密码不正确，请重新输入。",
  EMAIL_NOT_VERIFIED: "请先打开验证邮件中的链接，再回来登录。",
  USER_ALREADY_EXISTS: "这个邮箱已注册，请登录或找回密码。",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "这个邮箱已注册，请登录或找回密码。",
  INVALID_TOKEN: "链接已失效，请重新申请。",
  TOKEN_EXPIRED: "链接已过期，请重新申请。",
  PASSWORD_TOO_SHORT: "密码至少需要 10 个字符。",
};
export function authError(error: { code?: string; status?: number }): string {
  if (error.status === 429) return "操作有些频繁，请稍后再试。";
  return (
    messages[error.code ?? ""] ??
    "暂时未能完成，请稍后重试。若注册邮件未收到，可以重新发送验证邮件。"
  );
}
