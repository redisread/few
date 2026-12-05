import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin as origin } from "../src/web-account.js";
import { account, origin as legacyOrigin, password } from "./local-accounts.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked directory produced by nsh package --target web");
const fixture = await sharp({
  create: { width: 48, height: 24, channels: 3, background: "#285566" },
})
  .png()
  .toBuffer();
const first = await account();
const second = await account();
const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(dist);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => console.error(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
  const authStatuses = [];
  context.on("response", (reply) => {
    const path = new URL(reply.url()).pathname;
    if (path.includes("/api/auth/")) {
      authStatuses.push([path, reply.status()]);
      if (reply.status() === 429) console.error("Authentication rate limit", authStatuses);
    }
  });
  async function login(email, target = page) {
    await target.locator('input[aria-label="邮箱地址"]').fill(email, { timeout: 8000 });
    await target.locator('input[aria-label="密码"]').fill(password);
    const signedIn = target.waitForResponse(`${origin}${localApiPrefix}/api/auth/sign-in/email`);
    await target.getByRole("button", { name: "登录", exact: true }).click();
    const response = await signedIn;
    assert.equal(response.status(), 204, "sign-in succeeds without exposing a response body");
    await target
      .getByText("我的衣橱", { exact: true })
      .waitFor({ timeout: 10_000 })
      .catch((cause) => {
        throw new Error(
          `Login did not open wardrobe; auth statuses: ${JSON.stringify(authStatuses)}`,
          { cause },
        );
      });
  }

  await page.goto(`${origin}/`);
  await page.getByRole("button", { name: "登录", exact: true }).waitFor();
  const auth = await page.evaluate(
    async ({ prefix, email, password }) => {
      // Assert on what same-origin JavaScript can read, not what the UI chooses to display.
      const login = await fetch(`${prefix}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe: true }),
      });
      const session = await fetch(`${prefix}/api/auth/get-session?disableCookieCache=true`);
      const sessionBody = await session.json();
      return {
        loginStatus: login.status,
        loginBodyReadable: (await login.text()).length !== 0,
        sessionKeys: Object.keys(sessionBody),
        userKeys: Object.keys(sessionBody.user ?? {}).sort(),
      };
    },
    { prefix: localApiPrefix, email: first, password },
  );
  assert.deepEqual(auth, {
    loginStatus: 204,
    loginBodyReadable: false,
    sessionKeys: ["user"],
    userKeys: ["emailVerified", "id"],
  });
  await page.reload();
  await page.getByText("我的衣橱", { exact: true }).waitFor();
  const legacy = await context.newPage();
  await legacy.goto(legacyOrigin);
  async function legacyAuth(action, input) {
    const status = await legacy.evaluate(
      async ({ action, input }) => {
        const result = await fetch(`/api/auth/${action}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        return result.status;
      },
      { action, input },
    );
    assert.equal(status, 200, action);
  }
  await legacyAuth("sign-in/email", { email: second, password });
  await page.getByRole("button", { name: "录入衣物", exact: true }).click();
  const name = "NSH 衣橱验收";
  await page.locator('input[aria-label="衣物名称"]').fill(name);
  await page.getByRole("button", { name: "选择衣物类型", exact: true }).click();
  await page.getByRole("button", { name: "上装 · 衬衫", exact: true }).click();
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "从相册选图", exact: true }).click();
  await (await choosing).setFiles([
    { name: "front.png", mimeType: "image/png", buffer: fixture },
    { name: "back.png", mimeType: "image/png", buffer: fixture },
  ]);
  await page.getByRole("img", { name: "衣物图片 1", exact: true }).waitFor();
  await page.getByRole("img", { name: "衣物图片 2", exact: true }).waitFor();

  await page.getByRole("button", { name: "裁成正方形", exact: true }).first().click();
  await page.getByRole("button", { name: "恢复原比例", exact: true }).waitFor();
  await page.getByRole("button", { name: "旋转 90°", exact: true }).last().click();
  await page.getByRole("button", { name: "保存衣物", exact: true }).waitFor();

  const assets = new Set();
  let failedSlotResponse;
  const uploads = [];
  const dimensions = [];
  await page.route(`${origin}${localApiPrefix}/api/assets/*/content`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    uploads.push(new URL(route.request().url()).pathname);
    const { width, height, format } = await sharp(route.request().postDataBuffer()).metadata();
    dimensions.push([width, height, format]);
    if (uploads.length === 2) {
      failedSlotResponse = (await route.fetch({ postData: Buffer.from("invalid image") })).status();
      return route.abort("failed");
    }
    return route.continue();
  });
  page.on("response", (reply) => {
    if (
      reply.ok() &&
      reply.request().method() === "GET" &&
      /^\/api\/assets\/[^/]+\/content$/.test(
        new URL(reply.url()).pathname.slice(localApiPrefix.length),
      )
    ) {
      assets.add(new URL(reply.url()).pathname);
    }
  });
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  await page.getByText("操作中断，已确认上传的照片会保留，可重试保存", { exact: true }).waitFor();
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  await page.getByRole("heading", { name, exact: true }).waitFor();
  assert.ok(failedSlotResponse >= 400 && failedSlotResponse < 500);
  assert.equal(uploads.length, 4);
  assert.equal(uploads[1], uploads[2]);
  assert.equal(new Set(uploads).size, 3);
  assert.deepEqual(dimensions, [
    [24, 24, "jpeg"],
    [24, 48, "jpeg"],
    [24, 48, "jpeg"],
    [24, 48, "jpeg"],
  ]);
  const firstImage = page.getByRole("img", { name, exact: true });
  const secondImage = page.getByRole("img", { name: `${name} · 图片 2`, exact: true });
  await firstImage.waitFor();
  await secondImage.waitFor();
  await page.goBack();
  await page.getByRole("button", { name, exact: true }).waitFor();
  await page.getByRole("button", { name: "录入衣物", exact: true }).click();
  await page.locator('input[aria-label="衣物名称"]').fill("不保存的草稿");
  await page.goForward();
  await page.getByRole("button", { name: "放弃草稿并返回", exact: true }).click();
  await secondImage.waitFor();
  await page.reload();
  await firstImage.waitFor();
  await secondImage.waitFor();
  assert.equal(assets.size, 2);
  assert.deepEqual(assets, new Set([uploads[0], uploads[3]]));
  for (const asset of assets) {
    assert.equal(
      (
        await legacy.request.get(new URL(asset.slice(localApiPrefix.length), legacyOrigin).href)
      ).status(),
      404,
    );
  }
  const overlap = "http://127.0.0.1:5191";
  assert.equal(
    (await page.request.get(origin, { headers: { Host: "127.0.0.1:5192" } })).status(),
    403,
  );
  for (const asset of assets) {
    const nshCookies = await context.cookies(new URL(asset, origin).href);
    assert.ok(nshCookies.some(({ name }) => name.startsWith("palette_nsh_")));
    for (const legacyHost of [legacyOrigin, overlap]) {
      const cookies = await context.cookies(new URL(asset, legacyHost).href);
      assert.ok(cookies.every(({ name }) => !name.startsWith("palette_nsh_")));
    }
    const legacyAsset = new URL(asset.slice(localApiPrefix.length), overlap);
    assert.notEqual((await legacy.request.get(legacyAsset.href)).status(), 200);
    assert.equal(
      (
        await legacy.request.get(new URL(asset, origin).href, {
          headers: { "Sec-Fetch-Site": "same-site" },
        })
      ).status(),
      403,
    );
  }
  await legacy.reload();
  await page.getByRole("button", { name: "返回衣橱", exact: true }).click();
  await page.getByRole("button", { name: "录入衣物", exact: true }).click();
  const draft = page.locator('input[aria-label="衣物名称"]');
  await draft.fill("切换旧网页时保留的草稿");
  const staleTab = await context.newPage();
  await staleTab.route(
    (url) => url.pathname === `${localApiPrefix}/api/auth/get-session`,
    (route) => route.fulfill({ json: null }),
  );
  await staleTab.route(`${origin}${localApiPrefix}/api/auth/sign-in/email`, (route) =>
    route.fulfill({ status: 401, json: { message: "测试登录被拒绝" } }),
  );
  await staleTab.goto(`${origin}/`);
  await staleTab.locator('input[aria-label="邮箱地址"]').fill(second);
  await staleTab.locator('input[aria-label="密码"]').fill("fixture-incorrect-password");
  await staleTab.getByRole("button", { name: "登录", exact: true }).click();
  await staleTab.getByText("测试登录被拒绝", { exact: true }).waitFor();
  await staleTab.close();
  assert.equal(await draft.inputValue(), "切换旧网页时保留的草稿");
  await legacyAuth("sign-out", {});
  assert.equal(await draft.inputValue(), "切换旧网页时保留的草稿");
  await page.getByRole("button", { name: "返回衣橱", exact: true }).click();
  await page.getByRole("button", { name: "放弃草稿并返回", exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await secondImage.waitFor();

  const otherTab = await context.newPage();
  await otherTab.goto(`${origin}/`);
  await otherTab.getByRole("button", { name, exact: true }).waitFor();
  const logoutUrl = `${origin}${localApiPrefix}/api/auth/sign-out`;
  await otherTab.route(
    logoutUrl,
    (route) => route.fulfill({ status: 500, json: { message: "测试退出结果未确认" } }),
    { times: 1 },
  );
  await otherTab.getByRole("button", { name: "我的", exact: true }).click();
  await otherTab.getByRole("button", { name: "退出登录", exact: true }).click();
  const retryLogout = otherTab.getByRole("button", { name: "重试退出", exact: true });
  await retryLogout.waitFor();
  const reconfirmed = otherTab.waitForResponse(
    (reply) => new URL(reply.url()).pathname === `${localApiPrefix}/api/auth/get-session`,
  );
  // Simulate a sibling tab reporting an uncertain account change while the session is still valid.
  await page.evaluate(() => {
    const channel = new BroadcastChannel("palette-account-v1");
    channel.postMessage("changed");
    channel.close();
  });
  assert.equal((await reconfirmed).status(), 200);
  await retryLogout.waitFor();
  assert.equal(await otherTab.getByRole("button", { name, exact: true }).count(), 0);
  await secondImage.waitFor();
  let logoutCommitted = false;
  let verificationDisconnected = false;
  const verificationStarted = Promise.withResolvers();
  const releaseVerification = Promise.withResolvers();
  const sessionEndpoint = `${localApiPrefix}/api/auth/get-session`;
  const logoutEndpoint = `${localApiPrefix}/api/auth/sign-out`;
  await otherTab.route(
    (url) => url.origin === origin && [sessionEndpoint, logoutEndpoint].includes(url.pathname),
    async (route) => {
      if (new URL(route.request().url()).pathname === logoutEndpoint) {
        const response = await route.fetch();
        assert.equal(response.status(), 204, "logout finished before the connection failure");
        logoutCommitted = true;
        return route.fulfill({ response });
      }
      if (logoutCommitted) {
        verificationStarted.resolve();
        await releaseVerification.promise;
        verificationDisconnected = true;
        return route.abort("failed");
      }
      return route.continue();
    },
  );
  try {
    await retryLogout.click();
    await Promise.race([
      verificationStarted.promise,
      page.waitForTimeout(8_000).then(() => {
        throw new Error("Logout did not start the follow-up session verification");
      }),
    ]);
    await firstImage.waitFor({ state: "detached" });
    await secondImage.waitFor({ state: "detached" });
  } finally {
    releaseVerification.resolve();
  }
  await otherTab
    .getByRole("button", { name: "重试退出", exact: true })
    .waitFor({ timeout: 20_000 })
    .catch((cause) => {
      throw new Error(
        `Expected interrupted verification: logout=${logoutCommitted}, disconnected=${verificationDisconnected}`,
        { cause },
      );
    });
  assert.ok(verificationDisconnected);
  await page.getByRole("button", { name: "登录", exact: true }).waitFor();
  assert.equal(await firstImage.count(), 0);
  await otherTab.unrouteAll();
  await otherTab.reload();
  await login(second, otherTab);
  const otherWardrobe = await page.request.get(`${origin}${localApiPrefix}/api/items?limit=30`);
  assert.equal(otherWardrobe.status(), 200);
  assert.deepEqual((await otherWardrobe.json()).items, []);
  for (const asset of assets) {
    assert.equal((await page.request.get(new URL(asset, origin).href)).status(), 404);
  }
  assert.equal(await firstImage.count(), 0);
  assert.equal(await secondImage.count(), 0);
  console.log(
    "NSH Web: claimed-slot retry, two private images, history, reload and cross-tab account switching passed",
  );
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
