import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../apps/web/src/server/index";
import * as mailService from "../apps/web/src/server/services/email";

const origin = "http://localhost:5173";
function authRequest(path: string, body: Record<string, string>, cookie?: string) {
  return app.request(
    `${origin}/api/auth/${path}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        "cf-connecting-ip": "192.0.2.10",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    },
    env,
  );
}
function latestEmailURL(message: mailService.TransactionalEmail | undefined) {
  if (!message || !("text" in message) || !message.text) throw new Error("验证邮件未生成");
  const url = message.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error("邮件没有链接");
  return url;
}

afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
  await env.DB.prepare("DELETE FROM rate_limit").run();
});

describe("真实 Workers/D1 邮箱密码认证", () => {
  it("过期密码重置 token 不能修改密码", async () => {
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "expired-test" });
    const email = `${crypto.randomUUID()}@example.com`;
    const password = "unchanged-password-42";
    await authRequest("sign-up/email", { name: "过期测试", email, password });
    await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    await authRequest("request-password-reset", { email, redirectTo: `${origin}/reset-password` });
    const redirect = await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    const token = new URL(redirect.headers.get("location") ?? origin).searchParams.get("token");
    expect(token).toBeTruthy();
    await env.DB.prepare("UPDATE verification SET expires_at=0 WHERE identifier=?")
      .bind(`reset-password:${token}`)
      .run();
    expect(
      (
        await authRequest("reset-password", {
          token: token ?? "",
          newPassword: "must-not-be-saved",
        })
      ).status,
    ).toBe(400);
    expect((await authRequest("sign-in/email", { email, password })).status).toBe(200);
  });

  it("密码重置令旧会话失效，重置 token 不可重复使用", async () => {
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "test-message" });
    const email = `${crypto.randomUUID()}@example.com`;
    const password = "old-password-42";
    await authRequest("sign-up/email", { name: "重置测试", email, password });
    await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    const login = await authRequest("sign-in/email", { email, password });
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const request = await authRequest("request-password-reset", {
      email,
      redirectTo: `${origin}/reset-password`,
    });
    expect(request.status).toBe(200);
    const redirect = await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    const location = redirect.headers.get("location");
    expect(location).toBeTruthy();
    const token = new URL(location ?? origin).searchParams.get("token");
    expect(token).toBeTruthy();
    const resetBody = { token: token ?? "", newPassword: "new-password-42" };
    expect((await authRequest("reset-password", resetBody)).status).toBe(200);
    expect((await authRequest("reset-password", resetBody)).status).toBe(400);
    expect((await authRequest("sign-in/email", { email, password })).status).toBe(401);
    expect(
      (await authRequest("sign-in/email", { email, password: resetBody.newPassword })).status,
    ).toBe(200);
    const session = await app.request(
      `${origin}/api/auth/get-session`,
      { headers: { cookie } },
      env,
    );
    expect(await session.json()).toBeNull();
  });

  it("发送失败保留账户，重发成功后能验证，重复注册不创建多份账户", async () => {
    const send = vi
      .spyOn(mailService, "sendEmail")
      .mockRejectedValueOnce(new Error("mail unavailable"));
    const email = `${crypto.randomUUID()}@example.com`;
    const credentials = { name: "重试测试", email, password: "password-for-retry" };
    expect((await authRequest("sign-up/email", credentials)).status).toBe(503);
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM "user" WHERE email = ?')
      .bind(email)
      .first<{ n: number }>();
    expect(count?.n).toBe(1);
    send.mockResolvedValue({ id: "retry" });
    expect((await authRequest("send-verification-email", { email })).status).toBe(200);
    await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    expect((await authRequest("sign-in/email", credentials)).status).toBe(200);
    await authRequest("sign-up/email", credentials);
    const afterRetry = await env.DB.prepare('SELECT COUNT(*) AS n FROM "user" WHERE email = ?')
      .bind(email)
      .first<{ n: number }>();
    expect(afterRetry?.n).toBe(1);
  });

  it("验证后才可登录；cookie可读取会话且退出后失效", async () => {
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "test-message" });
    const email = `${crypto.randomUUID()}@example.com`;
    const password = "Palette-test-password-42";
    const signup = await authRequest("sign-up/email", { name: "测试衣橱", email, password });
    expect(signup.status).toBe(200);
    expect(send).toHaveBeenCalledOnce();
    const pending = await authRequest("sign-in/email", { email, password });
    expect(pending.status).toBe(403);
    const verified = await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    expect(verified.status).toBe(302);
    expect(verified.headers.get("location")).not.toContain("error=");
    const login = await authRequest("sign-in/email", { email, password });
    expect(login.status).toBe(200);
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    expect(cookie).toContain("session_token");
    const session = await app.request(
      `${origin}/api/auth/get-session`,
      { headers: { cookie } },
      env,
    );
    expect(await session.json()).toMatchObject({ user: { email, emailVerified: true } });
    expect((await authRequest("sign-out", {}, cookie)).status).toBe(200);
    const signedOut = await app.request(
      `${origin}/api/auth/get-session`,
      { headers: { cookie } },
      env,
    );
    expect(await signedOut.json()).toBeNull();
  });

  it("未登录业务请求被拒绝且跨站注册请求不能发送邮件", async () => {
    expect((await app.request(`${origin}/api/me`, {}, env)).status).toBe(401);
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "test-message" });
    const response = await app.request(
      `${origin}/api/auth/sign-up/email`,
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://attacker.example" },
        body: JSON.stringify({
          name: "测试",
          email: `${crypto.randomUUID()}@example.com`,
          password: "password-42-long",
        }),
      },
      env,
    );
    expect(response.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("原生邮箱会话边界", () => {
  const nativeRequest = (
    path: string,
    body: Record<string, string>,
    headers: Record<string, string> = {},
  ) =>
    app.request(
      `${origin}/api/auth/${path}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "expo-origin": "palette://", ...headers },
        body: JSON.stringify(body),
      },
      env,
    );

  it("原生注册、重发和找回密码使用可信网页回调，不发送原生凭据到邮件链接", async () => {
    const send = vi
      .spyOn(mailService, "sendEmail")
      .mockResolvedValue({ id: "native-registration" });
    const credentials = {
      email: `${crypto.randomUUID()}@example.com`,
      password: "native-signup-password-42",
    };
    const callbackURL = `${origin}/login?verified=1`;
    expect(
      (await nativeRequest("sign-up/email", { ...credentials, name: "衣谱用户", callbackURL }))
        .status,
    ).toBe(200);
    expect((await nativeRequest("sign-in/email", credentials)).status).toBe(403);
    expect(
      (await nativeRequest("send-verification-email", { email: credentials.email, callbackURL }))
        .status,
    ).toBe(200);
    const link = latestEmailURL(send.mock.calls.at(-1)?.[1]);
    expect(new URL(link).origin).toBe(origin);
    const verified = await app.request(link, {}, env);
    expect(verified.status).toBe(302);
    expect(verified.headers.get("location")).toBe(callbackURL);
    expect((await nativeRequest("sign-in/email", credentials)).status).toBe(200);
    expect(
      (
        await nativeRequest("request-password-reset", {
          email: credentials.email,
          redirectTo: `${origin}/reset-password`,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await nativeRequest("request-password-reset", {
          email: `missing-${crypto.randomUUID()}@example.com`,
          redirectTo: `${origin}/reset-password`,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await nativeRequest("send-verification-email", {
          email: credentials.email,
          callbackURL: "https://attacker.example",
        })
      ).status,
    ).toBe(403);
  });

  it("原生仍须验证邮箱，安全 cookie 可恢复且退出后服务端失效", async () => {
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "native-test" });
    const credentials = {
      email: `${crypto.randomUUID()}@example.com`,
      password: "native-test-password-42",
    };
    await authRequest("sign-up/email", { ...credentials, name: "原生测试" });
    expect((await nativeRequest("sign-in/email", credentials)).status).toBe(403);
    await app.request(latestEmailURL(send.mock.calls.at(-1)?.[1]), {}, env);
    const login = await nativeRequest("sign-in/email", credentials);
    expect(login.status).toBe(200);
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    expect(cookie).toContain("session_token");
    const session = await app.request(
      `${origin}/api/auth/get-session`,
      { headers: { cookie } },
      env,
    );
    expect(await session.json()).toMatchObject({
      user: { email: credentials.email, emailVerified: true },
    });
    expect((await nativeRequest("sign-out", {}, { cookie })).status).toBe(200);
    const revoked = await app.request(
      `${origin}/api/auth/get-session`,
      { headers: { cookie } },
      env,
    );
    expect(await revoked.json()).toBeNull();
  });

  it("拒绝未知 scheme，expo-origin 不能覆盖恶意浏览器 Origin", async () => {
    const send = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "must-not-send" });
    const body = {
      name: "拒绝",
      email: `${crypto.randomUUID()}@example.com`,
      password: "native-test-password-42",
    };
    expect(
      (await nativeRequest("sign-up/email", body, { "expo-origin": "attacker://" })).status,
    ).toBe(403);
    expect(
      (await nativeRequest("sign-up/email", body, { origin: "https://attacker.example" })).status,
    ).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });
});
