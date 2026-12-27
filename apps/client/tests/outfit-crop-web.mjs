import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin as origin } from "../src/web-account.js";
import { password } from "./local-accounts.mjs";
import { seedOutfit } from "./outfit-action-fixture.mjs";
import { assertMarker, assertPixels, pattern } from "./photo-crop-fixture.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const name = "合成效果图裁剪";
const jpeg = await sharp(await pattern(240, 160, [35, 40]))
  .jpeg({ quality: 95 })
  .toBuffer();
const { first, second, api, readPhoto, source, itemIds, imageId } = await seedOutfit(name, jpeg);
const sharedName = "共用原图的另一套穿搭";
const [firstTop, secondTop, ...otherItems] = itemIds;
const sharedItemIds = [secondTop, firstTop, ...otherItems];
const { revision } = await api("/api/bootstrap", {});
const shared = await api("/api/outfits", {
  revision,
  outfit: { name: sharedName, itemIds: sharedItemIds, imageId },
});
const server = await serveWeb(dist);
let browser;

try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 320, height: 760 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const dialog = page.getByRole("dialog", { name: "裁剪与旋转" });
  const button = (label, scope = page) => scope.getByRole("button", { name: label, exact: true });
  const image = (label, scope = page) => scope.getByRole("img", { name: label, exact: true });
  const outfitPath = `/api/outfits/${source.id}`;
  const assetPath = (id) => `${origin}${localApiPrefix}/api/assets/${id}/content`;
  const writes = [];
  page.on("request", (req) => {
    if (
      /\/api\/(assets|outfits)(\/|$)/.test(new URL(req.url()).pathname) &&
      ["POST", "PUT", "PATCH"].includes(req.method())
    ) {
      writes.push(req.method());
    }
  });

  async function login(target, email) {
    await target.goto(origin);
    await target.getByRole("textbox", { name: "邮箱地址" }).fill(email);
    await target.locator('input[aria-label="密码"]').fill(password);
    const result = target.waitForResponse((response) =>
      response.url().endsWith("/api/auth/sign-in/email"),
    );
    await button("登录", target).click();
    assert.equal((await result).status(), 204);
    await target.getByRole("heading", { name: "我的衣橱", exact: true }).waitFor();
  }

  async function decode(node, dataUrl) {
    const image = dataUrl ? new window.Image() : (node.querySelector("img") ?? node);
    if (dataUrl) image.src = dataUrl;
    await image.decode();
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return { width, height, pixels: Array.from(context.getImageData(0, 0, width, height).data) };
  }

  const picture = (locator) => locator.evaluate(decode);
  const pixelsOf = (bytes) =>
    page.locator("body").evaluate(decode, `data:image/jpeg;base64,${bytes.toString("base64")}`);

  async function openCrop() {
    await button("调整图片").click();
    await expect(dialog).toBeVisible();
  }

  async function crop() {
    await button("旋转 90°", dialog).click();
    await button("4:3", dialog).click();
    const zoom = dialog.getByRole("slider", { name: "放大" });
    await zoom.press("Home");
    for (let step = 0; step < 20; step += 1) await zoom.press("ArrowRight");
    await expect(zoom).toHaveAttribute("aria-valuenow", "2");
    await dialog.getByRole("slider", { name: "水平位置" }).press("End");
    await dialog.getByRole("slider", { name: "垂直位置" }).press("Home");
    await expect(button("应用调整", dialog)).toBeEnabled();
    const preview = await picture(image("裁剪预览", dialog));
    assert.deepEqual([preview.width, preview.height], [80, 60]);
    assertMarker(preview.pixels, 80, 60, 40, 35, 4);
    return preview;
  }

  async function readOutfit() {
    const { outfit } = await api(outfitPath);
    assert.equal(outfit.id, source.id);
    assert.equal(outfit.name, name);
    assert.deepEqual(
      outfit.items.map((item) => item.id),
      itemIds,
    );
    return outfit;
  }

  await login(page, first);
  const originalPixels = await pixelsOf(jpeg);
  await button("穿搭").click();
  await button(name).click();
  await button("编辑穿搭").click();

  assert.deepEqual(await picture(image("穿搭效果图")), originalPixels);
  await page.route(assetPath(imageId), (route) => route.fulfill({ status: 503 }), { times: 1 });
  await button("调整图片").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(button("调整图片")).toBeEnabled();
  await expect(dialog).toHaveCount(0);
  assert.deepEqual(await picture(image("穿搭效果图")), originalPixels);
  assert.deepEqual(writes, []);

  await openCrop();
  assert.deepEqual(await picture(image("裁剪预览", dialog)), originalPixels);
  await crop();
  await button("取消裁剪", dialog).click();
  await expect(dialog).toHaveCount(0);
  assert.deepEqual(await picture(image("穿搭效果图")), originalPixels);

  await openCrop();
  await button("应用调整", dialog).click();
  await expect(dialog).toHaveCount(0);
  await expect(image("待保存的穿搭效果图")).toHaveCount(0);
  assert.equal((await readOutfit()).imageId, imageId);
  assert.deepEqual(writes, []);

  await openCrop();
  const discarded = await crop();
  await button("应用调整", dialog).click();
  await expect(dialog).toHaveCount(0);
  assert.deepEqual(await picture(image("待保存的穿搭效果图")), discarded);
  await button("返回").click();
  await button("放弃修改并返回").click();
  await button("编辑穿搭").click();
  assert.deepEqual(await picture(image("穿搭效果图")), originalPixels);
  assert.equal((await readOutfit()).imageId, imageId);
  assert.deepEqual(writes, []);

  await openCrop();
  const final = await crop();
  await button("应用调整", dialog).click();
  await expect(dialog).toHaveCount(0);
  await openCrop();
  assert.deepEqual(await picture(image("裁剪预览", dialog)), final);
  await button("重置调整", dialog).click();
  await expect(button("应用调整", dialog)).toBeEnabled();
  const { width, height } = await picture(image("裁剪预览", dialog));
  assert.deepEqual([width, height], [240, 160]);
  await button("取消裁剪", dialog).click();
  assert.deepEqual(await picture(image("待保存的穿搭效果图")), final);
  assert.deepEqual(writes, []);

  const updateURL = `${origin}${localApiPrefix}${outfitPath}`;
  let workerUpdates = 0;
  await page.route(
    updateURL,
    async (route) => {
      assert.equal(route.request().method(), "PATCH");
      const stored = await route.fetch({ maxRetries: 0 });
      assert.equal(stored.status(), 200);
      workerUpdates += 1;
      await route.abort("connectionclosed");
    },
    { times: 1 },
  );
  const uploaded = page.waitForResponse(
    (response) => response.request().method() === "PUT" && response.url().endsWith("/content"),
  );
  const lost = page.waitForEvent(
    "requestfailed",
    (request) => request.url() === updateURL && request.method() === "PATCH",
  );
  await button("保存穿搭").click();
  const upload = await uploaded;
  assert.equal(upload.status(), 200);
  const uploadedId = new URL(upload.url()).pathname.split("/").at(-2);
  const disconnected = await lost;
  assert.equal(disconnected.failure()?.errorText, "net::ERR_CONNECTION_CLOSED");
  assert.equal(disconnected.postDataJSON().outfit.imageId, uploadedId);
  await expect(page.getByRole("alert")).toContainText("保存结果未确认");
  await expect(button("保存穿搭")).toBeDisabled();
  assert.deepEqual(await picture(image("待保存的穿搭效果图")), final);
  assert.equal(workerUpdates, 1);
  assert.deepEqual(writes, ["POST", "PUT", "PATCH"]);

  // The fixture's Worker session signed in separately from the NSH browser.
  const outfit = await readOutfit();
  const { outfit: otherOutfit } = await api(`/api/outfits/${shared.id}`);
  assert.equal(otherOutfit.id, shared.id);
  assert.equal(otherOutfit.name, sharedName);
  assert.equal(otherOutfit.imageId, imageId);
  assert.deepEqual(
    otherOutfit.items.map((item) => item.id),
    sharedItemIds,
  );
  assert.equal(outfit.imageId, uploadedId);
  assert.notEqual(outfit.imageId, imageId);
  const [original, savedBytes] = await Promise.all([
    readPhoto(otherOutfit.imageId),
    readPhoto(outfit.imageId),
  ]);
  assert.deepEqual(original, jpeg);
  await assertPixels(savedBytes, 80, 60, 40, 35);
  assert.deepEqual(await pixelsOf(savedBytes), final);

  await button("返回").click();
  await button("放弃修改并返回").click();
  await button("编辑穿搭").click();
  assert.deepEqual(await picture(image("穿搭效果图")), final);
  assert.deepEqual(writes, ["POST", "PUT", "PATCH"]);
  const other = await browser.newContext();
  await login(await other.newPage(), second);
  for (const id of [imageId, outfit.imageId]) {
    assert.equal((await other.request.get(assetPath(id))).status(), 404);
  }
  console.log("320px 效果图裁剪、共用原图保留、上传一次、保存回执丢失无重放及私图隔离通过");
} finally {
  await browser?.close();
  await server.close();
}
