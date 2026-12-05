import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { origin, password, seedPrivatePhoto } from "./local-accounts.mjs";
import { mailFor, verifyLatestMail } from "./registration-mail.mjs";

const newPassword = "local-nsh-reset-password";
const feedback =
  "如果这个邮箱已注册，请打开收件箱或垃圾邮件中的重置链接。设置新密码后，返回衣谱登录。";
const itemList = `${localWebOrigin}${localApiPrefix}/api/items`;

export async function seedPasswordReset() {
  const email = `nsh-reset-${crypto.randomUUID().slice(0, 8)}@example.com`;
  assert.deepEqual(await mailFor(email), []);
  const response = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      name: "找回密码测试账号",
      callbackURL: "/login?verified=1",
    }),
    redirect: "error",
  });
  assert.equal(response.status, 200);
  await response.body?.cancel();
  await verifyLatestMail(email, 0);
  const items = await seedPrivatePhoto(email);
  return { email, password, newPassword, ...items };
}

export async function completePasswordReset(browser, account) {
  const messages = await mailFor(account.email);
  assert.equal(messages.length, 2, "one verification and one reset email");
  const link = messages.at(-1)?.match(/https?:\/\/\S+/)?.[0];
  assert.ok(link, "a reset link was sent to the local mailbox");
  const reset = new URL(link);
  assert.equal(reset.origin, origin);
  assert.match(reset.pathname, /^\/api\/auth\/reset-password\/[a-zA-Z0-9]+$/);
  assert.equal(reset.searchParams.get("callbackURL"), "/reset-password");
  const page = await browser.newPage();
  try {
    const invalid = new URL(reset);
    invalid.pathname = "/api/auth/reset-password/invalid-test-token";
    await page.goto(invalid.href);
    await expect(page.getByRole("alert")).toContainText("重置链接无效或已过期");
    await expect(page.getByRole("link", { name: "重新申请重置链接" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
    await page.goto(reset.href);
    await expect(page).toHaveURL(
      (url) =>
        url.origin === origin &&
        url.pathname === "/reset-password" &&
        url.searchParams.has("token"),
    );
    await page.getByLabel("密码", { exact: true }).fill(account.newPassword);
    await page.getByRole("button", { name: "保存新密码" }).click();
    await expect(page.getByRole("status")).toContainText("密码已更新，请使用新密码登录。");
    await page.goto(reset.href);
    await expect(page.getByRole("alert")).toContainText("重置链接无效或已过期");
  } finally {
    await page.close();
  }
}

async function verifyWeb(bundle) {
  assert.ok(bundle, "pass the unpacked NSH Web bundle");
  const account = await seedPasswordReset();
  const server = await serveWeb(bundle);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
    const page = await context.newPage();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const field = (label) => page.locator(`input[aria-label="${label}"]`);
    const resetPath = `${localWebOrigin}${localApiPrefix}/api/auth/request-password-reset`;
    const signInPath = `${localWebOrigin}${localApiPrefix}/api/auth/sign-in/email`;
    async function signIn(secret, status) {
      await field("邮箱地址").fill(account.email);
      await field("密码").fill(secret);
      const response = page.waitForResponse(signInPath);
      await button("登录").click();
      assert.equal((await response).status(), status);
    }
    await page.goto(localWebOrigin);
    await field("邮箱地址").fill("invalid-email");
    await field("密码").fill("unsent-password");
    await button("忘记密码？").click();
    await expect(page.getByRole("heading", { name: "找回密码" })).toBeVisible();
    await expect(field("密码")).toHaveCount(0);
    await button("发送密码重置邮件").click();
    await expect(page.getByRole("alert")).toHaveText("请填写有效的邮箱地址");

    const unknown = `missing-${crypto.randomUUID()}@example.com`;
    await field("邮箱地址").fill(unknown);
    const unknownResponse = page.waitForResponse(resetPath);
    await button("发送密码重置邮件").click();
    assert.equal((await unknownResponse).status(), 204);
    await expect(page.getByText(feedback, { exact: true })).toBeVisible();
    assert.deepEqual(await mailFor(unknown), []);

    await field("邮箱地址").fill(account.email);
    await expect(page.getByText(feedback, { exact: true })).toHaveCount(0);
    await page.route(resetPath, (route) => route.fulfill({ status: 503 }), { times: 1 });
    await button("发送密码重置邮件").click();
    await expect(page.getByRole("alert")).toHaveText("暂时无法申请重置，请稍后重试。");
    await expect(field("邮箱地址")).toHaveValue(account.email);
    const sent = page.waitForResponse(resetPath);
    const send = button("发送密码重置邮件");
    await send.click();
    const response = await sent;
    assert.equal(response.status(), 204);
    assert.equal(await response.headerValue("set-cookie"), null);
    assert.deepEqual(response.request().postDataJSON(), {
      email: account.email,
      redirectTo: "/reset-password",
    });
    await expect(page.getByText(feedback, { exact: true })).toBeVisible();
    assert.equal((await context.request.get(itemList)).status(), 401);
    assert.equal((await context.request.get(resetPath)).status(), 405);
    assert.equal(
      (await context.request.post(resetPath, { headers: { Origin: origin } })).status(),
      403,
    );
    assert.equal(
      (
        await context.request.post(`${localWebOrigin}${localApiPrefix}/api/auth/reset-password`)
      ).status(),
      404,
    );
    await completePasswordReset(browser, account);

    await button("返回登录").click();
    await expect(field("邮箱地址")).toHaveValue(account.email);
    await expect(field("密码")).toHaveValue("");
    await signIn(account.password, 401);
    await expect(page.getByRole("alert")).toBeVisible();
    await signIn(account.newPassword, 204);
    await expect(button(account.privateItem)).toBeVisible();
    const after = await context.request.get(itemList);
    assert.equal(after.status(), 200);
    const { items } = await after.json();
    assert.ok(
      items.some((item) => item.id === account.privateItemId && item.name === account.privateItem),
    );
    const detail = await context.request.get(`${itemList}/${account.privateItemId}`);
    assert.equal(detail.status(), 200);
    const { item } = await detail.json();
    assert.equal(item.typeId, "top_shirt");
    assert.deepEqual(item.imageIds, [account.privatePhotoId]);
    await button(account.privateItem).click();
    await expect(page.getByRole("img", { name: account.privateItem, exact: true })).toBeVisible();
    console.log("NSH 独立邮件重置、无效与已用链接、旧密码拒绝、新密码和衣物私图读回通过");
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await verifyWeb(process.argv[2]);
