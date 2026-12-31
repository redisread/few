import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, password } from "./local-accounts.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");
const first = await account();
const second = await account();
const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const text = (value) => page.getByText(value, { exact: true });
  const name = page.locator("input[aria-label=显示名称]");
  const myHeading = page.getByRole("heading", { name: "我的", exact: true });
  const profileEndpoint = "**/api/me";
  const saveEndpoint = "**/api/auth/update-user";
  async function login(email) {
    await page.locator("input[aria-label=邮箱地址]").fill(email);
    await page.locator("input[aria-label=密码]").fill(password);
    await button("登录").click();
    await expect(button("清理历史")).toBeVisible();
  }

  await page.goto(localWebOrigin);
  await login(first);
  await expect(button("回收站")).toHaveCount(0);
  await expect(button("退出登录")).toHaveCount(0);
  await button("录入衣物").click();
  const draftName = page.locator("input[aria-label=衣物名称]");
  await draftName.fill("未保存的衬衫");
  await page.evaluate(() => {
    window.location.hash = "account";
  });
  await button("继续编辑").click();
  await expect(draftName).toHaveValue("未保存的衬衫");
  await page.evaluate(() => {
    window.location.hash = "account";
  });
  await button("放弃并返回").click();
  await expect(myHeading).toBeVisible();
  await button("穿搭").click();
  await button("我的").click();
  await expect(myHeading).toBeVisible();
  await expect(text(`登录邮箱：${first}`)).toBeVisible();
  await expect(text("在用衣物 0 件")).toBeVisible();
  await page.goBack();
  await expect(button("新建穿搭")).toBeVisible();
  await page.goForward();
  await expect(myHeading).toBeVisible();
  await expect(name).toHaveValue("NSH 测试账号");

  await name.fill("   ");
  await button("保存名称").click();
  await expect(text("请填写显示名称")).toBeVisible();
  await name.fill("  Few测试新名  ");
  const failedSave = (route) =>
    route.fulfill({ status: 503, json: { message: "本地模拟保存失败" } });
  await page.route(saveEndpoint, failedSave);
  await button("保存名称").click();
  await expect(text("本地模拟保存失败")).toBeVisible();
  await expect(name).toHaveValue("  Few测试新名  ");
  await page.unroute(saveEndpoint, failedSave);

  const release = Promise.withResolvers();
  await page.route(saveEndpoint, async (route) => {
    await release.promise;
    await route.continue();
  });
  const saveReply = page.waitForResponse(saveEndpoint);
  try {
    const submitted = page.waitForRequest(saveEndpoint);
    await button("保存名称").click();
    await submitted;
    await page.goBack();
    await expect(myHeading).toBeVisible();
    await expect(button("保存中…")).toBeDisabled();
    await expect(page).toHaveURL(/#account$/);
  } finally {
    release.resolve();
  }
  const saved = await saveReply;
  assert.equal(saved.status(), 204);
  assert.equal(
    Boolean(await saved.headerValue("set-cookie")),
    false,
    "profile save keeps the session cookie unchanged",
  );
  await expect(text("资料已保存")).toBeVisible();
  await expect(name).toHaveValue("Few测试新名");
  await page.unroute(saveEndpoint);
  await page.reload();
  await expect(name).toHaveValue("Few测试新名");

  await button("回收站").click();
  await expect(page).toHaveURL(/#trash$/);
  await expect(text("回收站为空")).toBeVisible();
  await page.goBack();
  await expect(myHeading).toBeVisible();
  await expect(text("回收站为空")).toHaveCount(0);
  await page.goForward();
  await expect(text("回收站为空")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#account$/);
  await expect(text("回收站为空")).toHaveCount(0);

  const statsEndpoint = "**/api/stats";
  await page.route(statsEndpoint, (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(button("重试统计")).toBeVisible();
  await expect(name).toHaveValue("Few测试新名");
  await page.unroute(statsEndpoint);
  await button("重试统计").click();
  await expect(text("在用衣物 0 件")).toBeVisible();

  await page.route(profileEndpoint, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), isDemo: true } });
  });
  await page.reload();
  await expect(text("公开演示账号的资料已锁定，衣橱数据由所有访客共享。")).toBeVisible();
  await expect(button("保存名称")).toHaveCount(0);
  await expect(name).toHaveCount(0);
  await page.unroute(profileEndpoint);

  assert.equal(
    (await page.request.get(`${localWebOrigin}${localApiPrefix}/api/auth/update-user`)).status(),
    405,
  );
  await button("退出登录").click();
  await login(second);
  await button("我的").click();
  await expect(text(`登录邮箱：${second}`)).toBeVisible();
  await expect(text(`登录邮箱：${first}`)).toHaveCount(0);
  await expect(name).toHaveValue("NSH 测试账号");
  assert.deepEqual(errors, []);
  console.log("NSH 我的：资料保存、失败重试、导航、回收站和换号隔离通过");
} finally {
  await browser.close();
  await server?.close();
}
