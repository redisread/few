import { createLocalMailbox } from "@palette/email/local";
import { afterEach, expect, it, vi } from "vitest";
import { sendEmail } from "../apps/web/src/server/services/email";

afterEach(() => vi.restoreAllMocks());
it("本地邮件可确定性模拟失败并且不记录未发送内容", async () => {
  const mailbox = createLocalMailbox({ fail: true });
  await expect(
    mailbox.send({ from: "a@example.com", to: "b@example.com", subject: "test", text: "test" }),
  ).rejects.toThrow("Local email delivery failed");
  expect(mailbox.messages).toEqual([]);
});
it("生产地址缺少邮件模式时拒绝而不是吞掉邮件", () => {
  expect(() =>
    sendEmail(
      { RESEND_API_KEY: "unused", APP_URL: "https://palette.jiahongw.com" },
      {
        from: "local@example.com",
        to: "recipient@example.com",
        subject: "local",
        text: "local",
      },
    ),
  ).toThrow("生产邮件必须配置 Resend");
});
it("默认邮件适配不因存在生产凭据访问网络", async () => {
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network blocked"));
  await expect(
    sendEmail(
      { RESEND_API_KEY: "unused" },
      {
        from: "local@example.com",
        to: "recipient@example.com",
        subject: "local",
        text: "local",
      },
    ),
  ).resolves.toHaveProperty("id");
  expect(network).not.toHaveBeenCalled();
});
