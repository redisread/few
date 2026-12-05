import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { account, origin, password } from "./local-accounts.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked directory produced by nsh package --target web");
const fixture = await sharp({
  create: { width: 48, height: 24, channels: 3, background: "#285566" },
})
  .png()
  .toBuffer();
const mime = {
  js: "text/javascript",
  wasm: "application/wasm",
  css: "text/css",
  html: "text/html",
};

const first = await account();
const second = await account();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => console.error(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
  await page.route(`${origin}/__nsh/**`, async (route) => {
    const name = new URL(route.request().url()).pathname.slice("/__nsh/".length) || "index.html";
    const type = name.split(".").at(-1);
    const body = await readFile(join(dist, name)).catch(() => null);
    await route.fulfill({
      status: body ? 200 : 404,
      body: body ?? "",
      contentType: mime[type] ?? "application/octet-stream",
    });
  });

  async function login(email) {
    await page.locator('input[aria-label="邮箱地址"]').fill(email);
    await page.locator('input[aria-label="密码"]').fill(password);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.getByText("我的衣橱", { exact: true }).waitFor();
  }

  await page.goto(`${origin}/__nsh/`);
  await login(first);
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

  let asset;
  const uploads = [];
  const dimensions = [];
  await page.route(`${origin}/api/assets/*/content`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    uploads.push(new URL(route.request().url()).pathname);
    const { width, height, format } = await sharp(route.request().postDataBuffer()).metadata();
    dimensions.push([width, height, format]);
    if (uploads.length === 2) return route.abort("failed");
    return route.continue();
  });
  page.on("response", (reply) => {
    if (
      reply.ok() &&
      reply.request().method() === "GET" &&
      /^\/api\/assets\/[^/]+\/content$/.test(new URL(reply.url()).pathname)
    ) {
      asset = new URL(reply.url()).pathname;
    }
  });
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  await page.getByText("操作中断，已确认上传的照片会保留，可重试保存", { exact: true }).waitFor();
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  await page.getByRole("heading", { name, exact: true }).waitFor();
  assert.deepEqual(uploads, [uploads[0], uploads[1], uploads[1]]);
  assert.notEqual(uploads[0], uploads[1]);
  assert.deepEqual(dimensions, [
    [24, 24, "jpeg"],
    [24, 48, "jpeg"],
    [24, 48, "jpeg"],
  ]);
  await page.getByRole("img", { name, exact: true }).waitFor();
  await page.reload();
  await page.getByRole("img", { name, exact: true }).waitFor();
  assert.ok(asset);

  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await login(second);
  await page.getByText("衣橱暂无衣物", { exact: true }).waitFor();
  assert.equal((await page.request.get(new URL(asset, origin).href)).status(), 404);
  assert.equal(await page.getByRole("img", { name, exact: true }).count(), 0);
  console.log(
    "NSH Web: login, image editing, save, reload, and private image account isolation passed",
  );
} finally {
  await browser.close();
}
