import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, password } from "./local-accounts.mjs";
import { assertMarker, assertPixels, pattern } from "./photo-crop-fixture.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");

const first = await account();
const second = await account();
const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const context = await browser.newContext({ viewport: { width: 320, height: 760 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
  const typeControl = (scope = page) =>
    scope.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name, scope = page) => scope.getByRole("option", { name, exact: true });
  const itemName = "裁剪像素验收";
  const dialog = page.getByRole("dialog", { name: "裁剪与旋转" });
  const assetPath = (id) => `${localApiPrefix}/api/assets/${id}/content`;
  let writes = 0;
  page.on("request", (request) => {
    if (
      /\/api\/(assets|items)(\/|$)/.test(new URL(request.url()).pathname) &&
      ["POST", "PATCH", "PUT"].includes(request.method())
    )
      writes++;
  });

  async function login(email) {
    await page.getByRole("textbox", { name: "邮箱地址" }).fill(email);
    await page.locator('input[aria-label="密码"]').fill(password);
    const signedIn = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/auth/sign-in/email") &&
        response.request().method() === "POST",
    );
    await button("登录").click();
    assert.equal((await signedIn).status(), 204);
    await expect(page.getByText("我的衣橱", { exact: true })).toBeVisible();
  }

  async function beginCrop(index) {
    await button(`裁剪图片 ${index}`).click();
    await expect(dialog).toBeVisible();
    await expect(button("应用调整", dialog)).toBeEnabled();
  }

  async function slider(name, keys, expected) {
    const element = dialog.getByRole("slider", { name, exact: true });
    for (const key of keys) await element.press(key);
    await expect(element).toHaveAttribute("aria-valuenow", String(expected));
  }

  async function renderedPreview(width, height, x, y) {
    await expect(button("应用调整", dialog)).toBeEnabled();
    assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth));
    const preview = dialog.getByRole("img", { name: "裁剪预览" });
    const result = await preview.evaluate(async (view) => {
      const image = view.querySelector("img") ?? view;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: canvas.width,
        height: canvas.height,
        rgba: Array.from(context.getImageData(0, 0, canvas.width, canvas.height).data),
      };
    });
    assert.deepEqual([result.width, result.height], [width, height]);
    if (x !== undefined && y !== undefined) assertMarker(result.rgba, width, height, x, y, 4);
    return result.rgba;
  }

  async function assertPreviewMatches(bytes, previewPixels) {
    const savedPixels = await page.evaluate(
      async (jpeg) => {
        const url = URL.createObjectURL(new Blob([Uint8Array.from(jpeg)], { type: "image/jpeg" }));
        try {
          const image = new window.Image();
          image.src = url;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          return Array.from(context.getImageData(0, 0, canvas.width, canvas.height).data);
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      [...bytes],
    );
    assert.ok(
      Buffer.from(savedPixels).equals(Buffer.from(previewPixels)),
      "saved pixels match the entire accepted preview",
    );
  }

  async function readback(id) {
    const response = await context.request.get(localWebOrigin + assetPath(id));
    assert.equal(response.status(), 200);
    return response.body();
  }

  async function detail(id) {
    const response = await context.request.get(
      `${localWebOrigin}${localApiPrefix}/api/items/${id}`,
    );
    assert.ok(response.ok());
    return (await response.json()).item;
  }

  await page.goto(localWebOrigin);
  await login(first);
  await button("录入衣物").click();
  await page.getByRole("textbox", { name: "衣物名称" }).fill(itemName);
  await typeControl().click();
  await typeOption("衬衫").click();
  const chooser = page.waitForEvent("filechooser");
  await button("从相册选图").click();
  const landscape = await pattern(240, 160, [35, 40]);
  const portrait = await pattern(160, 240, [32, 185]);
  const boundary = await pattern(220, 99, [110, 48]);
  await (await chooser).setFiles([
    { name: "landscape.png", mimeType: "image/png", buffer: landscape },
    { name: "portrait.png", mimeType: "image/png", buffer: portrait },
    { name: "integral-boundary.png", mimeType: "image/png", buffer: boundary },
  ]);
  await beginCrop(1);
  await button("4:3", dialog).click();
  await button("旋转 90°", dialog).click();
  await slider("放大", ["Home", ...Array(20).fill("ArrowRight")], 2);
  await slider("水平位置", ["End"], 100);
  await slider("垂直位置", ["Home"], 0);
  const landscapePreview = await renderedPreview(80, 60, 40, 35);
  await button("应用调整", dialog).click();
  await expect(dialog).toBeHidden();
  await beginCrop(3);
  await button("4:3", dialog).click();
  await slider("放大", ["Home", "ArrowRight", "ArrowRight"], 1.1);
  const boundaryPreview = await renderedPreview(120, 90);
  await button("应用调整", dialog).click();
  await expect(dialog).toBeHidden();
  assert.equal(writes, 0, "applying a crop stays in the clothing draft");

  const create = page.waitForResponse(
    (response) => response.url().endsWith("/api/items") && response.request().method() === "POST",
  );
  await button("保存衣物").click();
  const created = await create;
  assert.ok(created.ok());
  const { id } = await created.json();
  const before = (await detail(id)).imageIds;
  const originalCover = await readback(before[0]);
  await assertPixels(originalCover, 80, 60, 40, 35);
  await assertPreviewMatches(originalCover, landscapePreview);
  await assertPreviewMatches(await readback(before[2]), boundaryPreview);

  await button("编辑衣物").click();
  await beginCrop(2);
  await button("3:4", dialog).click();
  await slider("放大", ["Home", ...Array(20).fill("ArrowRight")], 2);
  await slider("水平位置", ["Home"], 0);
  await slider("垂直位置", ["End"], 100);
  await renderedPreview(80, 106, 32, 51);
  const writesBeforeCancel = writes;
  await button("取消裁剪", dialog).click();
  await expect(dialog).toBeHidden();
  await button("返回衣物详情").click();
  assert.deepEqual((await detail(id)).imageIds, before);
  assert.equal(writes, writesBeforeCancel);

  await button("编辑衣物").click();
  await beginCrop(2);
  await button("3:4", dialog).click();
  await slider("放大", ["Home", ...Array(20).fill("ArrowRight")], 2);
  await slider("水平位置", ["Home"], 0);
  await slider("垂直位置", ["End"], 100);
  await renderedPreview(80, 106, 32, 51);
  await button("应用调整", dialog).click();
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  assert.deepEqual((await detail(id)).imageIds, before);
  assert.equal(writes, writesBeforeCancel);

  await button("编辑衣物").click();
  await beginCrop(2);
  await button("3:4", dialog).click();
  await slider("放大", ["Home", ...Array(20).fill("ArrowRight")], 2);
  await slider("水平位置", ["Home"], 0);
  await slider("垂直位置", ["End"], 100);
  const portraitPreview = await renderedPreview(80, 106, 32, 51);
  await button("应用调整", dialog).click();
  const save = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${id}`) && response.request().method() === "PATCH",
  );
  await button("保存衣物").click();
  assert.ok((await save).ok());
  const after = (await detail(id)).imageIds;
  assert.equal(after[0], before[0]);
  assert.notEqual(after[1], before[1]);
  assert.equal(after[2], before[2]);
  const editedPhoto = await readback(after[1]);
  await assertPixels(editedPhoto, 80, 106, 32, 51);
  await assertPreviewMatches(editedPhoto, portraitPreview);
  assert.deepEqual(await readback(before[0]), originalCover);
  await expect(button("编辑衣物")).toBeVisible();

  const writesBeforeUnchanged = writes;
  await button("编辑衣物").click();
  await beginCrop(2);
  await slider("水平位置", ["End"], 100);
  const unchangedPreview = await renderedPreview(80, 106, 32, 51);
  await assertPreviewMatches(editedPhoto, unchangedPreview);
  await button("应用调整", dialog).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("textbox", { name: "品牌" }).fill("保留原图验收");
  const update = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${id}`) && response.request().method() === "PATCH",
  );
  await button("保存衣物").click();
  assert.ok((await update).ok());
  assert.equal(writes, writesBeforeUnchanged + 1, "unchanged crop never asks for an upload");
  assert.deepEqual((await detail(id)).imageIds, after);
  assert.deepEqual(await readback(after[1]), editedPhoto);
  await expect(button("编辑衣物")).toBeVisible();

  await button("我的").click();
  await button("退出登录").click();
  await login(second);
  await expect(page.getByText(itemName, { exact: true })).toHaveCount(0);
  for (const imageId of new Set([...before, ...after])) {
    assert.equal((await context.request.get(localWebOrigin + assetPath(imageId))).status(), 404);
  }
  console.log("320px 裁剪尺寸、偏心标记、预览像素、取消与换号隔离通过");
} finally {
  await browser.close();
  await server?.close();
}
