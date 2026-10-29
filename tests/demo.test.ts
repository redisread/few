import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { app } from "../apps/web/src/server/index";

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM rate_limit").run();
});

it("演示入口无需邮箱密码，拒绝跨站请求并建立可用会话", async () => {
  const url = "http://localhost:5173/api/auth/sign-in/demo";
  expect(
    (await app.request(url, { method: "POST", headers: { origin: "https://evil.example" } }, env))
      .status,
  ).toBe(403);
  const response = await app.request(
    url,
    {
      method: "POST",
      headers: { origin: "http://localhost:5173", "content-type": "application/json" },
      body: "{}",
    },
    env,
  );
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const me = await app.request("http://localhost:5173/api/me", { headers: { cookie } }, env);
  expect(me.status).toBe(200);
  expect(await me.json()).toMatchObject({ isDemo: true, user: { emailVerified: true } });
});

it("共享会话可编辑业务，但不能修改身份、重置密码或撤销其他人的会话", async () => {
  const post = (path: string, body: object = {}, cookie = "") =>
    app.request(
      `http://localhost:5173/api/${path}`,
      {
        method: "POST",
        headers: { origin: "http://localhost:5173", "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      },
      env,
    );
  const enter = await post("auth/sign-in/demo");
  const cookie = enter.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  for (const [path, body] of [
    ["update-user", { name: "被修改" }],
    ["change-email", { newEmail: "other@example.com" }],
    ["change-password", { currentPassword: "old-password", newPassword: "new-password" }],
    ["delete-user", {}],
    ["revoke-sessions", {}],
  ] as const)
    expect((await post(`auth/${path}`, body, cookie)).status, path).toBe(403);
  expect((await post("auth/set-password", { newPassword: "new-password" }, cookie)).status).toBe(
    404,
  );
  for (const path of [
    "request-password-reset",
    "send-verification-email",
    "sign-up/email",
    "sign-in/email",
  ]) {
    expect(
      (
        await post(`auth/${path}`, {
          email: "PALETTE-TEST@palette.jiahongw.com",
          name: "占用",
          password: "password-12345",
        })
      ).status,
      path,
    ).toBe(403);
  }
  const bootstrap = (await (await post("bootstrap", {}, cookie)).json()) as { revision: number };
  expect(
    (
      await post(
        "items",
        { revision: bootstrap.revision, item: { name: "访客新增", typeId: "top_shirt" } },
        cookie,
      )
    ).status,
  ).toBe(201);
  const second = await post("auth/sign-in/demo");
  expect(second.status, await second.clone().text()).toBe(200);
  const otherCookie = second.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  expect((await post("auth/sign-out", {}, cookie)).status).toBe(200);
  expect(
    (await app.request("http://localhost:5173/api/me", { headers: { cookie: otherCookie } }, env))
      .status,
  ).toBe(200);
});
