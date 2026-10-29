export function emailTransport(env: {
  APP_URL?: string;
  EMAIL_TRANSPORT?: string;
}): "local" | "resend" {
  const hostname = env.APP_URL ? new URL(env.APP_URL).hostname : null;
  const local = !hostname || ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  if (!local && env.EMAIL_TRANSPORT !== "resend") throw new Error("生产邮件必须配置 Resend");
  if (!env.EMAIL_TRANSPORT || env.EMAIL_TRANSPORT === "local") return "local";
  if (env.EMAIL_TRANSPORT === "resend") return "resend";
  throw new Error("未知邮件适配器");
}
