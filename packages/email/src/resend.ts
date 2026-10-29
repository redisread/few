import { z } from "zod";

import type { TransactionalEmail } from "./contract";

export type { TransactionalEmail } from "./contract";

const acceptedEmail = z.object({ id: z.string().min(1) });
export async function sendResendEmail(
  env: { RESEND_API_KEY: string },
  message: TransactionalEmail,
) {
  if (!env.RESEND_API_KEY) throw new Error("邮件服务尚未配置");
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...message, to: [message.to] }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("邮件服务暂时不可用");
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("邮件服务暂时不可用");
  }
  const result = acceptedEmail.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new Error("邮件服务返回无效结果");
  return result.data;
}
