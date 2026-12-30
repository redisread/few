import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { itemInputSchema } from "@palette/api/item-input";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, origin as backend, password } from "./local-accounts.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");
const first = await account();
const second = await account();
const reply = await fetch(`${backend}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { Origin: backend, "Content-Type": "application/json" },
  body: JSON.stringify({ email: first, password }),
});
assert.ok(reply.ok, `fixture sign-in returned ${reply.status}`);
const cookie = reply.headers
  .getSetCookie()
  .find((value) => value.startsWith("better-auth.session_token="))
  ?.split(";")[0];
assert.ok(cookie);
await reply.body?.cancel();

async function fixture(path, input, method = input === undefined ? "GET" : "POST") {
  const response = await fetch(backend + path, {
    method,
    headers: { Cookie: cookie, Origin: backend, "Content-Type": "application/json" },
    body: input === undefined ? undefined : JSON.stringify(input),
  });
  assert.ok(response.ok, `${method} ${path}: ${response.status}`);
  return response.json();
}

async function upload(width, height, background) {
  const { id } = await fixture("/api/assets", {});
  const response = await fetch(`${backend}/api/assets/${id}/content`, {
    method: "PUT",
    headers: { Cookie: cookie, Origin: backend, "Content-Type": "image/jpeg" },
    body: await sharp({ create: { width, height, channels: 3, background } })
      .jpeg()
      .toBuffer(),
  });
  assert.ok(response.ok);
  await response.body?.cancel();
  return id;
}

function retireUnattachedAsset(owner, id) {
  assert.match(owner, /^[a-z0-9_-]{1,128}$/i);
  assert.match(id, /^[0-9a-f-]{36}$/i);
  // Simulate collection of a single unattached asset owned by this test account.
  const result = JSON.parse(
    execFileSync(
      "corepack",
      [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--json",
        "--command",
        `UPDATE assets SET status='deleting' WHERE id='${id}' AND user_id='${owner}' AND status='ready'
         AND NOT EXISTS(SELECT 1 FROM item_images WHERE asset_id='${id}')
         AND NOT EXISTS(SELECT 1 FROM outfit_images WHERE asset_id='${id}') RETURNING id`,
      ],
      { cwd: fileURLToPath(new URL("../../../", import.meta.url)), encoding: "utf8" },
    ),
  );
  assert.deepEqual(result[0].results, [{ id }]);
}

const firstPhoto = await upload(60, 25, "#345678");
const secondPhoto = await upload(42, 80, "#876543");
const initial = await fixture("/api/bootstrap", {});
const longSceneName = `${"W".repeat(39)}Z`;
const longScene = await fixture("/api/scenes", { revision: initial.revision, name: longSceneName });
const originalName = `${"W".repeat(99)}Z`;
const top = await fixture("/api/items", {
  revision: longScene.revision,
  item: {
    name: originalName,
    typeId: "top_shirt",
    imageIds: [firstPhoto, secondPhoto],
    brand: "原品牌",
    colorName: "原来的色名",
    colorHex: "#252525",
  },
});
const pants = await fixture("/api/items", {
  revision: top.revision,
  item: { name: "原有长裤", typeId: "bottom_trousers" },
});
const shoes = await fixture("/api/items", {
  revision: pants.revision,
  item: { name: "验证鞋", typeId: "shoes_sneakers" },
});
const outfit = await fixture("/api/outfits", {
  revision: shoes.revision,
  outfit: { name: "编辑关联穿搭", itemIds: [top.id, pants.id, shoes.id] },
});
const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const button = (name, tab = page) => tab.getByRole("button", { name, exact: true });
  const typeControl = (tab = page) => tab.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name, tab = page) => tab.getByRole("option", { name, exact: true });
  const field = (label, tab = page) =>
    tab.locator("input,textarea").and(tab.getByLabel(label, { exact: true }));
  const dateButtonLabel = (value) => value;
  const dateFieldButton = (label, tab = page) =>
    tab.getByRole("combobox", { name: new RegExp(`^${label}(，.*)?$`) });
  async function selectDate(label, value, tab = page) {
    await dateFieldButton(label, tab).click();
    const target = tab.getByRole("button", { name: dateButtonLabel(value), exact: true });
    for (let month = 0; month < 12 && !(await target.isVisible().catch(() => false)); month += 1) {
      await tab.getByRole("button", { name: "上个月", exact: true }).click();
    }
    await expect(target).toBeVisible();
    await target.click();
  }
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  async function assertTextFits(locator, description) {
    const layout = await locator.evaluate((element) => {
      const label = element.querySelector("[aria-label]") ?? element;
      const range = document.createRange();
      range.selectNodeContents(label);
      const text = Array.from(range.getClientRects(), ({ left, right }) => ({ left, right }));
      const bounds = element.getBoundingClientRect();
      return { text, left: bounds.left, right: bounds.right, viewport: innerWidth };
    });
    assert.ok(
      layout.text.length > 0 &&
        layout.left >= 0 &&
        layout.right <= layout.viewport &&
        layout.text.every(({ left, right }) => left >= layout.left && right <= layout.right),
      `the full ${description} fits at 320px: ${JSON.stringify(layout)}`,
    );
  }
  async function login(tab, email) {
    await field("邮箱地址", tab).fill(email);
    await field("密码", tab).fill(password);
    await button("登录", tab).click();
  }
  await page.goto(localWebOrigin);
  await login(page, first);
  await button(originalName).click();
  await expect(heading(originalName)).toBeVisible();
  await assertTextFits(heading(originalName), "garment heading");
  await button("编辑衣物").click();
  await expect(heading("编辑衣物")).toBeVisible();
  await expect(field("品牌")).toHaveValue("原品牌");
  await expect(page.getByRole("img", { name: "衣物图片 2", exact: true })).toBeVisible();
  async function addPhoto(label = "从相册选图") {
    const chooser = page.waitForEvent("filechooser");
    await button(label).click();
    await (await chooser).setFiles({
      name: "extra.jpg",
      mimeType: "image/jpeg",
      buffer: await sharp({ create: { width: 54, height: 20, channels: 3, background: "#654321" } })
        .jpeg()
        .toBuffer(),
    });
  }
  await addPhoto();
  await expect(page.getByRole("img", { name: "衣物图片 3", exact: true })).toBeVisible();
  await button("方形裁剪图片 3").click();
  await button("将图片 2 设为主图").click();
  await button("旋转图片 1").click();
  await field("衣物名称").fill("已编辑的衬衫");
  await field("品牌").fill("本地验证品牌");
  await selectDate("购入日期", "2026-10-24");
  await field("购买价格（元）").fill("19.99");
  await field("备注").fill("保留输入的备注\n第二行");
  await button("春").click();
  const longSceneButton = button(longSceneName);
  await expect(longSceneButton).toBeVisible();
  await assertTextFits(longSceneButton, "scene name");
  await longSceneButton.click();
  await expect(longSceneButton).toHaveAttribute("aria-pressed", "true");
  await button("上班").click();
  await field("颜色名称").fill("墨色");
  await fixture(
    `/api/items/${pants.id}`,
    {
      revision: outfit.revision,
      item: { name: "另一端改名的长裤", typeId: "bottom_trousers" },
    },
    "PATCH",
  );
  const staleResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${top.id}`) && response.request().method() === "PATCH",
  );
  await button("保存衣物").click();
  assert.equal((await staleResponse).status(), 409);
  await expect(field("衣物名称")).toHaveValue("已编辑的衬衫");
  await expect(field("购买价格（元）")).toHaveValue("19.99");
  await expect(field("备注")).toHaveValue("保留输入的备注\n第二行");
  assert.equal((await fixture(`/api/items/${top.id}`)).item.name, originalName);

  await button("刷新内容并保留输入").click();
  await expect(page.getByRole("alert")).toContainText("已保留你的输入");
  const savedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${top.id}`) && response.request().method() === "PATCH",
  );
  await button("保存衣物").click();
  const saved = await savedResponse;
  assert.equal(saved.status(), 200);
  const owner = await saved.request().headerValue("x-palette-expected-owner");
  assert.match(owner, /^[a-z0-9_-]{1,128}$/i);
  await expect(heading("已编辑的衬衫")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#item=${top.id}$`));
  const firstSave = (await fixture(`/api/items/${top.id}`)).item;
  assert.equal(firstSave.brand, "本地验证品牌");
  assert.equal(firstSave.purchasedOn, "2026-10-24");
  assert.equal(firstSave.priceFen, 1999);
  assert.equal(firstSave.colorName, "墨色");
  assert.equal(firstSave.colorHex, "#252525");
  assert.equal(firstSave.notes, "保留输入的备注\n第二行");
  assert.deepEqual(firstSave.seasons, ["spring"]);
  assert.deepEqual(
    firstSave.sceneIds.toSorted(),
    [initial.scenes.find(({ name }) => name === "上班").id, longScene.id].toSorted(),
  );
  assert.notEqual(firstSave.imageIds[0], secondPhoto);
  assert.equal(firstSave.imageIds[1], firstPhoto);
  const rotatedReply = await fetch(`${backend}/api/assets/${firstSave.imageIds[0]}/content`, {
    headers: { Cookie: cookie },
  });
  assert.ok(rotatedReply.ok);
  const rotated = await sharp(Buffer.from(await rotatedReply.arrayBuffer())).metadata();
  assert.equal(rotated.width, 80);
  assert.equal(rotated.height, 42);
  assert.equal(firstSave.imageIds.length, 3);
  const addedReply = await fetch(`${backend}/api/assets/${firstSave.imageIds[2]}/content`, {
    headers: { Cookie: cookie },
  });
  assert.ok(addedReply.ok);
  const cropped = await sharp(Buffer.from(await addedReply.arrayBuffer())).metadata();
  assert.equal(cropped.width, 20);
  assert.equal(cropped.height, 20);

  await button("编辑衣物").click();
  await expect(field("品牌")).toHaveValue("本地验证品牌");
  await expect(longSceneButton).toHaveAttribute("aria-pressed", "true");
  await assertTextFits(longSceneButton, "scene name after reopening");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("移除图片 3").click();
  await button("移除图片 2").click();
  await typeControl().click();
  await typeOption("长裤").click();
  await button("保存衣物").click();
  await expect(heading("确认类型变更")).toBeVisible();
  await expect(button("保存类型")).toBeDisabled();
  await button("保留 另一端改名的长裤 · 下装").click();
  await button("返回编辑").click();
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  await expect(heading("已编辑的衬衫")).toBeVisible();
  await button("编辑衣物").click();
  for (const index of [1, 2, 3]) {
    await expect(page.getByRole("img", { name: `衣物图片 ${index}`, exact: true })).toBeVisible();
  }
  await expect(typeControl()).toHaveValue("衬衫");
  const afterCancel = (await fixture(`/api/items/${top.id}`)).item;
  assert.equal(afterCancel.typeId, firstSave.typeId);
  assert.deepEqual(afterCancel.imageIds, firstSave.imageIds);
  const unchangedOutfit = (await fixture(`/api/outfits/${outfit.id}`)).outfit;
  assert.deepEqual(
    unchangedOutfit.items.map(({ id }) => id),
    [top.id, pants.id, shoes.id],
  );

  await button("移除图片 3").click();
  await button("移除图片 2").click();
  await button("自定义颜色（十六进制）").click();
  await field("颜色代码（#RRGGBB）").fill("#223344");
  await addPhoto();
  await expect(page.getByRole("img", { name: "衣物图片 2", exact: true })).toBeVisible();
  await typeControl().click();
  await typeOption("长裤").click();
  const typePreviewPath = `**/api/items/${top.id}/type-change?*`;
  const crowdedPlan = async (route) => {
    const preview = await route.fetch();
    assert.ok(preview.ok());
    const plan = await preview.json();
    const extras = Array.from({ length: 38 }, (_, index) => ({
      id: crypto.randomUUID(),
      name: `配饰 ${index + 1}`,
      category: "accessory",
      cleared: false,
    }));
    await route.fulfill({
      json: {
        ...plan,
        outfits: Array.from({ length: 22 }, (_, index) => ({
          id: crypto.randomUUID(),
          name: `高容量穿搭 ${index + 1}`,
          deleted: false,
          items: [
            { id: top.id, name: "待改类型衣物", category: "bottom", cleared: false },
            { id: pants.id, name: `移除测试长裤 ${index + 1}`, category: "bottom", cleared: false },
            ...extras,
          ],
          conflicts: [{ category: "bottom", label: "下装", limit: 1 }],
        })),
      },
    });
  };
  await page.route(typePreviewPath, crowdedPlan);
  const attemptedPatches = [];
  const watchOversized = (request) => {
    if (request.url().endsWith(`/api/items/${top.id}`) && request.method() === "PATCH") {
      attemptedPatches.push(request);
    }
  };
  page.on("request", watchOversized);
  await button("保存衣物").click();
  await expect(heading("确认类型变更")).toBeVisible();
  for (let index = 1; index <= 22; index++) {
    await button(`保留 移除测试长裤 ${index} · 下装`).click();
  }
  await button("保存类型").click();
  await expect(page.getByRole("alert")).toContainText("已保留你的输入");
  assert.deepEqual(attemptedPatches, []);
  await expect(button("移出 移除测试长裤 22 · 下装")).toHaveAttribute("aria-pressed", "false");
  await expect(button("保存类型")).toBeEnabled();
  page.off("request", watchOversized);
  await page.unroute(typePreviewPath, crowdedPlan);
  await button("返回编辑").click();

  await button("保存衣物").click();
  await expect(heading("确认类型变更")).toBeVisible();
  await button("保留 另一端改名的长裤 · 下装").click();
  const excluded = button("移出 另一端改名的长裤 · 下装");
  const confirmType = button("保存类型");
  let unavailableId;
  const unavailableAsset = async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    unavailableId = route.request().postDataJSON().item.imageIds[1];
    retireUnattachedAsset(owner, unavailableId);
    const rejection = await route.fetch();
    assert.equal(rejection.status(), 409);
    assert.equal((await rejection.json()).code, "ASSET_UNAVAILABLE");
    await route.fulfill({ response: rejection });
  };
  await page.route(`**/api/items/${top.id}`, unavailableAsset);
  await confirmType.click();
  await expect(page.getByRole("alert")).toContainText("图片");
  await page.unroute(`**/api/items/${top.id}`, unavailableAsset);
  assert.deepEqual((await fixture(`/api/items/${top.id}`)).item.imageIds, firstSave.imageIds);
  assert.equal((await fixture(`/api/items/${top.id}`)).item.typeId, firstSave.typeId);
  assert.deepEqual(
    (await fixture(`/api/outfits/${outfit.id}`)).outfit.items.map(({ id }) => id),
    unchangedOutfit.items.map(({ id }) => id),
  );
  await expect(excluded).toHaveAttribute("aria-pressed", "false");
  await expect(confirmType).toBeEnabled();
  await page.goBack();
  await button("继续编辑").click();
  await expect(excluded).toHaveAttribute("aria-pressed", "false");
  await expect(confirmType).toBeEnabled();
  const beforeRefresh = (await fixture(`/api/items/${top.id}`)).item;
  await fixture("/api/scenes", { revision: beforeRefresh.revision, name: "另一端无关场景" });
  await confirmType.click();
  await button("刷新内容并保留输入").click();
  await expect(page.getByRole("alert")).toContainText("已保留你的输入");
  await button("保存衣物").click();
  await expect(excluded).toHaveAttribute("aria-pressed", "false");
  await expect(confirmType).toBeEnabled();
  await confirmType.click();
  await expect(heading("已编辑的衬衫")).toBeVisible();
  const afterTypeChange = (await fixture(`/api/items/${top.id}`)).item;
  assert.equal(afterTypeChange.typeId, "bottom_trousers");
  assert.equal(afterTypeChange.colorName, "墨色");
  assert.equal(afterTypeChange.colorHex, "#223344");
  assert.equal(afterTypeChange.imageIds.length, 2);
  assert.equal(afterTypeChange.imageIds[0], firstSave.imageIds[0]);
  assert.notEqual(afterTypeChange.imageIds[1], unavailableId);
  const replacement = await fetch(`${backend}/api/assets/${afterTypeChange.imageIds[1]}/content`, {
    headers: { Cookie: cookie },
  });
  assert.ok(replacement.ok);
  const retriedPhoto = await sharp(Buffer.from(await replacement.arrayBuffer())).metadata();
  assert.equal(retriedPhoto.width, 54);
  assert.equal(retriedPhoto.height, 20);
  const revisedOutfit = (await fixture(`/api/outfits/${outfit.id}`)).outfit;
  assert.ok(revisedOutfit.items.some(({ id }) => id === top.id));
  assert.ok(revisedOutfit.items.every(({ id }) => id !== pants.id));

  await button("编辑衣物").click();
  await field("品牌").fill("保存结果核对品牌");
  const lostResult = async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    const response = await route.fetch();
    assert.ok(response.ok(), "fixture persisted before the response was masked");
    await route.fulfill({ status: 503, json: { message: "本地模拟保存响应丢失" } });
  };
  await page.route(`**/api/items/${top.id}`, lostResult);
  await button("保存衣物").click();
  await expect(page.getByRole("alert")).toContainText("保存结果未确认");
  await page.unroute(`**/api/items/${top.id}`, lostResult);
  await page.goBack();
  await expect(heading("已编辑的衬衫")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#item=${top.id}$`));
  await button("编辑衣物").click();
  await expect(field("品牌")).toHaveValue("保存结果核对品牌");
  await button("返回衣物详情").click();
  await expect(page).toHaveURL(new RegExp(`#item=${top.id}$`));

  await expect(page.getByText("保存结果核对品牌", { exact: true })).toBeVisible();

  await button("编辑衣物").click();
  await field("品牌").fill("本地并发品牌");
  await field("备注").fill("本地独有备注");
  await button("将图片 2 设为主图").click();
  await button("周末").click();
  const beforeConflict = (await fixture(`/api/items/${top.id}`)).item;
  const newScene = await fixture("/api/scenes", {
    revision: beforeConflict.revision,
    name: "另一端新增场景",
  });
  const remotePhoto = await upload(65, 30, "#956741");
  const remoteImages = [remotePhoto, beforeConflict.imageIds[0]];
  await fixture(
    `/api/items/${top.id}`,
    {
      revision: newScene.revision,
      item: {
        ...itemInputSchema.strip().parse(beforeConflict),
        sceneIds: [...beforeConflict.sceneIds, newScene.id],
        brand: "另一端品牌",
        purchasedOn: "2026-11-02",
        imageIds: remoteImages,
      },
    },
    "PATCH",
  );

  const scenesPath = "**/api/scenes";
  const unavailableScenes = (route) => route.fulfill({ status: 503 });
  await page.route(scenesPath, unavailableScenes);
  await button("保存衣物").click();
  await button("刷新内容并保留输入").click();
  await expect(heading("核对另一端的修改")).toBeVisible();
  await expect(page.getByText("本地草稿：本地并发品牌", { exact: true })).toBeVisible();
  await expect(page.getByText("另一端：另一端品牌", { exact: true })).toBeVisible();
  await expect(page.getByText("另一端：2026年11月2日", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "本地草稿图片 1", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "另一端图片 1", exact: true })).toBeVisible();
  await expect(page.getByText(/另一端：.*场景 \d+ 名称暂不可用/)).toBeVisible();
  await expect(button("确认并继续编辑")).toBeDisabled();
  await expect(button("重新读取场景")).toBeVisible();
  await page.unroute(scenesPath, unavailableScenes);
  await button("重新读取场景").click();
  await expect(page.getByText(/另一端：.*另一端新增场景/)).toBeVisible();
  await button("采用另一端的场景").click();
  await button("保留草稿的品牌").click();
  await expect(button("确认并继续编辑")).toBeDisabled();
  await button("采用另一端图片").click();
  await button("确认并继续编辑").click();
  await expect(field("品牌")).toHaveValue("本地并发品牌");
  await expect(field("备注")).toHaveValue("本地独有备注");
  await expect(dateFieldButton("购入日期")).toContainText("2026年11月2日");
  await button("保存衣物").click();
  await expect(heading("已编辑的衬衫")).toBeVisible();
  const afterConflict = (await fixture(`/api/items/${top.id}`)).item;
  assert.equal(afterConflict.brand, "本地并发品牌");
  assert.equal(afterConflict.notes, "本地独有备注");
  assert.equal(afterConflict.purchasedOn, "2026-11-02");
  assert.deepEqual(afterConflict.imageIds, remoteImages);
  assert.ok(afterConflict.sceneIds.includes(newScene.id));
  assert.ok(
    !afterConflict.sceneIds.includes(initial.scenes.find(({ name }) => name === "周末").id),
  );

  await button("编辑衣物").click();
  await field("备注").fill("失效旧图恢复后保留");
  await button("将图片 2 设为主图").click();
  const extraScene = await fixture("/api/scenes", {
    revision: afterConflict.revision,
    name: "详情新增场景",
  });
  const expiredOldImage = afterConflict.imageIds[1];
  await fixture(
    `/api/items/${top.id}`,
    {
      revision: extraScene.revision,
      item: {
        ...itemInputSchema.strip().parse(afterConflict),
        imageIds: [afterConflict.imageIds[0]],
        sceneIds: [...afterConflict.sceneIds, extraScene.id],
      },
    },
    "PATCH",
  );
  retireUnattachedAsset(owner, expiredOldImage);
  await button("保存衣物").click();
  await button("刷新内容并保留输入").click();
  await expect(heading("核对另一端的修改")).toBeVisible();
  await button("保留草稿图片").click();
  await button("确认并继续编辑").click();
  await button("保存衣物").click();
  await expect(
    page.getByText("图片 1 已不可用，请移除或重新选图。", { exact: true }),
  ).toBeVisible();
  await expect(button("保存衣物")).toBeDisabled();
  await expect(field("备注")).toHaveValue("失效旧图恢复后保留");
  await expect(page.getByRole("img", { name: "衣物图片 2", exact: true })).toBeVisible();
  await addPhoto("从相册替换图片 1");
  await expect(page.getByRole("img", { name: "衣物图片 1", exact: true })).toBeVisible();
  const isScenesRead = (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === `${localApiPrefix}/api/scenes`;
  await page.route(scenesPath, unavailableScenes);
  const failedScenesRead = page.waitForResponse(isScenesRead);
  await button("保存衣物").click();
  assert.equal((await failedScenesRead).status(), 503);
  await expect(heading("已编辑的衬衫")).toBeVisible();
  await expect(page.getByText(/^场景 \d+ 名称暂不可用$/)).toBeVisible();
  await expect(page.getByText("另一端新增场景", { exact: true })).toBeVisible();
  await page.unroute(scenesPath, unavailableScenes);
  const retriedScenesRead = page.waitForResponse(isScenesRead);
  await button("重新读取场景").click();
  assert.equal((await retriedScenesRead).status(), 200);
  await expect(page.getByText(/详情新增场景/)).toBeVisible();
  const afterReplacement = (await fixture(`/api/items/${top.id}`)).item;
  assert.equal(afterReplacement.notes, "失效旧图恢复后保留");
  assert.notEqual(afterReplacement.imageIds[0], expiredOldImage);
  assert.equal(afterReplacement.imageIds[1], afterConflict.imageIds[0]);
  assert.ok(afterReplacement.sceneIds.includes(extraScene.id));

  await button("返回衣橱").click();
  await button("另一端改名的长裤").click();
  await button("编辑衣物").click();
  await field("品牌").fill("清理冲突保留的草稿");
  const currentPants = (await fixture(`/api/items/${pants.id}`)).item;
  await fixture(`/api/items/${pants.id}/clearance`, {
    revision: currentPants.revision,
    clearedOn: "2026-10-24",
    disposition: "donated",
    reason: "验证另一端清理",
  });
  await button("保存衣物").click();
  await button("刷新内容并保留输入").click();
  await expect(page.getByRole("alert")).toContainText("衣物状态已更新，已保留你的输入");
  await expect(field("品牌")).toHaveValue("清理冲突保留的草稿");
  await expect(button("保存衣物")).toHaveCount(0);
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  await expect(heading("另一端改名的长裤")).toBeVisible();
  await expect(button("编辑衣物")).toHaveCount(0);
  await button("返回衣橱").click();
  await button("验证鞋").click();
  await button("编辑衣物").click();
  await field("品牌").fill("删除后保留的草稿");
  await typeControl().click();
  await typeOption("长裤").click();
  await button("保存衣物").click();
  await expect(heading("确认类型变更")).toBeVisible();
  await button("保留 已编辑的衬衫 · 下装").click();
  const currentShoes = (await fixture(`/api/items/${shoes.id}`)).item;
  await fixture(`/api/items/${shoes.id}/delete`, {
    revision: currentShoes.revision,
    cascade: true,
  });
  const deletedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${shoes.id}`) && response.request().method() === "PATCH",
  );
  await button("保存类型").click();
  assert.equal((await deletedResponse).status(), 404);
  await expect(heading("确认类型变更")).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("衣橱已更新，已保留你的输入");
  await expect(field("品牌")).toHaveValue("删除后保留的草稿");
  await expect(button("保存衣物")).toHaveCount(0);
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  await expect(page.getByRole("alert")).toContainText("衣物不存在");
  await button("返回衣橱").click();
  await button("已编辑的衬衫").click();

  await button("编辑衣物").click();
  await field("衣物名称").fill("从详情放弃的草稿");
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  await expect(heading("已编辑的衬衫")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#item=${top.id}$`));

  await button("编辑衣物").click();
  await field("衣物名称").fill("不离开本页的草稿");
  await page.goBack();
  await button("继续编辑").click();
  await expect(field("衣物名称")).toHaveValue("不离开本页的草稿");

  const other = await context.newPage();
  await other.goto(`${localWebOrigin}/#account`);
  await button("退出登录", other).click();
  await login(other, second);
  await expect(button("清理历史", other)).toBeVisible();
  await expect(heading("编辑衣物")).toHaveCount(0);
  await expect(button("已编辑的衬衫")).toHaveCount(0);
  const oldWrite = await other.request.patch(
    `${localWebOrigin}${localApiPrefix}/api/items/${top.id}`,
    {
      headers: { Origin: localWebOrigin, "X-Palette-Expected-Owner": owner },
      data: {
        revision: revisedOutfit.revision,
        item: { name: "被隔离的写入", typeId: "bottom_trousers" },
      },
    },
  );
  assert.equal(oldWrite.status(), 401);
  assert.equal((await fixture(`/api/items/${top.id}`)).item.name, "已编辑的衬衫");
  assert.deepEqual(errors, []);
  console.log("NSH 衣物编辑、原图、冲突输入、类型影响、返回和换号隔离通过");
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
