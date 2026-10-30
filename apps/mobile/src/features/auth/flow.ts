import { z } from "zod";

export type AuthMode = "login" | "signup" | "verify" | "forgot";
type AuthFailure = { code?: string; status?: number };
type Reply = Promise<{ error?: AuthFailure | null }>;
type Client = {
  signUp: {
    email: (input: { email: string; password: string; name: string; callbackURL: string }) => Reply;
  };
  signIn: { email: (input: { email: string; password: string }) => Reply };
  sendVerificationEmail: (input: { email: string; callbackURL: string }) => Reply;
  requestPasswordReset: (input: { email: string; redirectTo: string }) => Reply;
};
const emailSchema = z.email("请填写有效的邮箱地址");
export async function submitAuthentication(
  mode: AuthMode,
  input: { email: string; password: string },
  client: Client,
  origin: string,
) {
  const result = { mode, authenticated: false, error: "", message: "" };
  const email = emailSchema.safeParse(input.email.trim());
  if (!email.success) return { ...result, error: "请填写有效的邮箱地址" };
  if (mode === "signup" && !z.string().min(10).max(128).safeParse(input.password).success)
    return { ...result, error: "密码需要 10–128 个字符" };
  if (mode === "login" && !input.password) return { ...result, error: "请填写密码" };
  const callbackURL = `${origin}/login?verified=1`;
  try {
    const response =
      mode === "signup"
        ? await client.signUp.email({
            email: email.data,
            password: input.password,
            name: "衣谱用户",
            callbackURL,
          })
        : mode === "login"
          ? await client.signIn.email({ email: email.data, password: input.password })
          : mode === "verify"
            ? await client.sendVerificationEmail({ email: email.data, callbackURL })
            : await client.requestPasswordReset({
                email: email.data,
                redirectTo: `${origin}/reset-password`,
              });
    if (response.error) {
      const { code, status } = response.error;
      if (code === "EMAIL_NOT_VERIFIED")
        return { ...result, mode: "verify" as const, message: "请先验证邮箱，再返回应用登录。" };
      if (code === "MAIL_DELIVERY_FAILED")
        return {
          ...result,
          mode: mode === "forgot" ? mode : ("verify" as const),
          error:
            mode === "forgot"
              ? "重置邮件暂时未能发送，请稍后重试。"
              : "账号已保留，但邮件暂时未能发送，请稍后重新发送验证邮件。",
        };
      return {
        ...result,
        error:
          code === "INVALID_EMAIL"
            ? "邮箱格式不正确"
            : status === 401
              ? "邮箱或密码不正确"
              : status === 429
                ? "尝试次数太多，请稍后再试"
                : "暂时无法完成，请稍后重试；已有账号可直接登录。",
      };
    }
    if (mode === "login") return { ...result, authenticated: true };
    if (mode === "forgot")
      return {
        ...result,
        message: "如果这个邮箱已注册，你将收到密码重置邮件。请在邮件中设置新密码，再回到应用登录。",
      };
    return {
      ...result,
      mode: "verify" as const,
      message: "如果这个邮箱需要验证，邮件已发送。请查看收件箱或垃圾邮件，完成验证后回到应用。",
    };
  } catch {
    return { ...result, error: "网络连接暂时中断，已保留输入，请重试。" };
  }
}
