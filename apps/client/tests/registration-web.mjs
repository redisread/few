import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { origin, password } from "./local-accounts.mjs";
import { mailFor, verificationLink, verifyLatestMail } from "./registration-mail.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");
const fresh = `registration-web-${crypto.randomUUID().slice(0, 8)}@example.com`;
const existing = `registration-existing-${crypto.randomUUID().slice(0, 8)}@example.com`;
assert.deepEqual(await mailFor(existing), [], "start against the isolated test mailbox");
const register = await fetch(`${origin}/api/auth/sign-up/email`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    email: existing,
    password,
    name: "已验证测试账号",
    callbackURL: "/login?verified=1",
  }),
});
assert.ok(register.ok);
await register.body?.cancel();
await verifyLatestMail(existing, 0);

const server = await serveWeb(process.argv[2]);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.paletteAccountBroadcasts = 0;
    const postMessage = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function (value) {
      if (this.name === "palette-account-v1" && value === "changed")
        window.paletteAccountBroadcasts++;
      return postMessage.call(this, value);
    };
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (label) => page.locator(`input[aria-label="${label}"]`);
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const path = (endpoint) => `${localWebOrigin}${localApiPrefix}/api/auth/${endpoint}`;

  function authResponse(endpoint) {
    return page.waitForResponse(
      (reply) => reply.url() === path(endpoint) && reply.request().method() === "POST",
    );
  }
  async function signIn(email, status) {
    await field("邮箱地址").fill(email);
    await field("密码").fill(password);
    const result = authResponse("sign-in/email");
    await button("登录").click();
    assert.equal((await result).status(), status);
  }
  async function assertNoSession() {
    const response = await context.request.get(path("get-session"));
    assert.equal(response.status(), 200);
    assert.equal(await response.json(), null);
    assert.equal(
      (await context.request.get(`${localWebOrigin}${localApiPrefix}/api/items`)).status(),
      401,
    );
  }

  await page.goto(localWebOrigin);
  await heading("登录衣橱").waitFor();
  await button("注册账号").click();
  await heading("注册衣谱").waitFor();
  assert.equal(await field("密码").getAttribute("autocomplete"), "new-password");
  await field("邮箱地址").fill(fresh);
  await field("密码").fill("too-short");
  await button("注册并发送验证邮件").click();
  await expect(page.getByRole("alert")).toContainText("10–128");
  assert.deepEqual(await mailFor(fresh), []);
  await field("密码").fill(password);
  const signup = authResponse("sign-up/email");
  await button("注册并发送验证邮件").click();
  const result = await signup;
  assert.equal(result.status(), 204);
  assert.equal(await result.headerValue("Set-Cookie"), null);
  await heading("验证邮箱").waitFor();
  await expect(field("密码")).toHaveCount(0);
  await assertNoSession();
  const sent = await mailFor(fresh);
  assert.equal(sent.length, 1);
  const expired = verificationLink(sent[0]);
  expired.searchParams.set("token", "invalid-test-token");
  const failedConfirmation = await context.newPage();
  await failedConfirmation.goto(expired.href);
  await expect(failedConfirmation.getByRole("alert")).toContainText("验证链接无效或已过期");
  await expect(failedConfirmation.getByText("邮箱已验证，请登录。", { exact: true })).toHaveCount(
    0,
  );
  await failedConfirmation.close();

  await button("返回登录").click();
  await signIn(fresh, 403);
  await heading("验证邮箱").waitFor();
  await assertNoSession();
  const beforeResend = await mailFor(fresh);
  assert.equal(beforeResend.length, 2);
  verificationLink(beforeResend.at(-1));
  const resend = authResponse("send-verification-email");
  await button("重新发送验证邮件").click();
  assert.equal((await resend).status(), 204);
  const redelivery = await mailFor(fresh);
  assert.equal(redelivery.length, beforeResend.length + 1);
  const confirmation = await context.newPage();
  await confirmation.goto(verificationLink(redelivery.at(-1)).href);
  assert.equal(confirmation.url(), `${origin}/login?verified=1`);
  await expect(confirmation.getByText("邮箱已验证，请登录。", { exact: true })).toBeVisible();
  await confirmation.close();
  await assertNoSession();

  await button("返回登录").click();
  await signIn(fresh, 204);
  await expect(page.getByText("衣橱暂无衣物", { exact: true })).toBeVisible();
  await button("我的").click();
  await expect(page.getByText(`登录邮箱：${fresh}`, { exact: true })).toBeVisible();
  await button("退出登录").click();
  await heading("登录衣橱").waitFor();

  await signIn(existing, 204);
  await expect(page.getByText("衣橱暂无衣物", { exact: true })).toBeVisible();
  await button("我的").click();
  await expect(page.getByText(`登录邮箱：${existing}`, { exact: true })).toBeVisible();

  // Registration requests are detached from an existing session in the proxy.
  const secondSignup = `registration-detached-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const detached = await context.request.post(path("sign-up/email"), {
    headers: { Origin: localWebOrigin },
    data: { email: secondSignup, password, name: "隔离验收账号", callbackURL: "/login?verified=1" },
  });
  assert.equal(detached.status(), 204);
  assert.equal(detached.headers()["set-cookie"], undefined);
  const profile = await context.request.get(`${localWebOrigin}${localApiPrefix}/api/me`);
  assert.equal((await profile.json()).user.email, existing);

  await button("退出登录").click();
  await heading("登录衣橱").waitFor();
  const otherTab = await context.newPage();
  await otherTab.goto(localWebOrigin);
  await otherTab.getByRole("button", { name: "注册账号", exact: true }).click();
  const otherPassword = otherTab.locator('input[aria-label="密码"]');
  await otherPassword.fill(password);
  const broadcastsBeforeFailure = await page.evaluate(() => window.paletteAccountBroadcasts);
  await page.route(path("sign-in/email"), (route) =>
    route.fulfill({
      status: 503,
      json: { code: "MAIL_DELIVERY_FAILED", message: "本地模拟投递失败" },
    }),
  );
  await signIn(fresh, 503);
  await heading("验证邮箱").waitFor();
  assert.equal(await page.evaluate(() => window.paletteAccountBroadcasts), broadcastsBeforeFailure);
  await expect(otherTab.getByRole("heading", { name: "注册衣谱", exact: true })).toBeVisible();
  await expect(otherPassword).toHaveValue(password);

  const wrongMethod = await context.request.get(path("sign-up/email"));
  assert.equal(wrongMethod.status(), 405);
  const wrongOrigin = await context.request.post(path("send-verification-email"), {
    headers: { Origin: origin },
    data: { email: fresh },
  });
  assert.equal(wrongOrigin.status(), 403);
  const hiddenInbox = await context.request.post(
    `${localWebOrigin}${localApiPrefix}/api/__nsh-registration-test/mail`,
    {
      headers: { Origin: localWebOrigin },
    },
  );
  assert.equal(hiddenInbox.status(), 404);
  console.log("320px NSH 注册、真实邮件重发、验证前后会话、空衣橱和既有账号通过");
} finally {
  await browser.close();
  await server.close();
}
