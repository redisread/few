import { sendResendEmail as sendEmail } from "@palette/email/resend";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.restoreAllMocks());
const config = { RESEND_API_KEY: "test-key" };
const message = {
  from: "Palette <noreply@palette.jiahongw.com>",
  to: "test@example.com",
  subject: "验证邮箱",
  text: "https://palette.jiahongw.com/verify",
};
it("通过 Resend 发送事务邮件并验证成功响应", async () => {
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ id: "email-id" }));
  await expect(sendEmail(config, message)).resolves.toEqual({ id: "email-id" });
  expect(request).toHaveBeenCalledWith(
    "https://api.resend.com/emails",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer test-key" }),
      body: JSON.stringify({ ...message, to: [message.to] }),
    }),
  );
});
it("缺少密钥不发请求，Resend失败不泄漏响应或收件人", async () => {
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ message: "private details" }, { status: 429 }));
  await expect(sendEmail({ RESEND_API_KEY: "" }, message)).rejects.toThrow("邮件服务尚未配置");
  expect(request).not.toHaveBeenCalled();
  await expect(sendEmail(config, message)).rejects.toThrow("邮件服务暂时不可用");
});
it("无邮件ID的成功响应不能视为成功", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
  await expect(sendEmail(config, message)).rejects.toThrow("邮件服务返回无效结果");
});
