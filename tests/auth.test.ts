import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../src/server";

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
function latestEmailURL(message: EmailMessageBuilder | undefined) {
  if (!message || !("text" in message) || !message.text) throw new Error("验证邮件未生成");
  const url = message.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error("邮件没有链接");
  return url;
}

afterEach(() => vi.restoreAllMocks());

describe("真实 Workers/D1 邮箱密码认证", () => {
  it("验证后才可登录；cookie可读取会话且退出后失效", async () => {
    const send = vi.spyOn(env.EMAIL, "send").mockResolvedValue({ messageId: "test-message" });
    const email = `${crypto.randomUUID()}@example.com`;
    const password = "Palette-test-password-42";
    const signup = await authRequest("sign-up/email", { name: "测试衣橱", email, password });
    expect(signup.status).toBe(200);
    expect(send).toHaveBeenCalledOnce();
    const pending = await authRequest("sign-in/email", { email, password });
    expect(pending.status).toBe(403);
    const verified = await app.request(latestEmailURL(send.mock.calls.at(-1)?.[0]), {}, env);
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
    const send = vi.spyOn(env.EMAIL, "send").mockResolvedValue({ messageId: "test-message" });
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
