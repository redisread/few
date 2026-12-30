import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, origin, password } from "./local-accounts.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");

async function fixtureFor(email) {
  const login = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.ok(login.ok, `fixture sign-in: ${login.status}`);
  const cookie = login.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    ?.split(";")[0];
  assert.ok(cookie);
  await login.body?.cancel();
  return async (path, input) => {
    const response = await fetch(origin + path, {
      method: input === undefined ? "GET" : "POST",
      headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
      body: input === undefined ? undefined : JSON.stringify(input),
    });
    assert.ok(response.ok, `${path}: ${response.status}`);
    return response.json();
  };
}

const first = await account();
const second = await account();
const owned = await fixtureFor(first);
const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  const button = (name, tab = page) => tab.getByRole("button", { name, exact: true });
  const typeControl = (tab = page) => tab.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name, tab = page) => tab.getByRole("option", { name, exact: true });
  const field = (label, tab = page) =>
    tab.locator("input,textarea").and(tab.getByLabel(label, { exact: true }));
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const sceneWrite = (response) =>
    response.request().method() === "POST" &&
    new URL(response.url()).pathname === `${localApiPrefix}/api/scenes`;
  const addScene = async (name) => {
    await button("新增场景").click();
    await field("场景名称").fill(name);
    await button("创建并选用").click();
  };
  async function signIn(tab, email) {
    await field("邮箱地址", tab).fill(email);
    await field("密码", tab).fill(password);
    await button("登录", tab).click();
  }
  async function openEdit(itemName) {
    await button("返回衣橱").click();
    await button(itemName).click();
    await button("编辑衣物").click();
    await expect(button("新增场景")).toBeEnabled();
  }
  await page.goto(localWebOrigin);
  await signIn(page, first);
  await button("录入衣物").click();
  await field("衣物名称").fill("带场景的衬衫");
  await typeControl().click();
  await typeOption("衬衫").click();
  await button("上班").click();
  const chooser = page.waitForEvent("filechooser");
  await button("从相册选图").click();
  await (await chooser).setFiles(
    await Promise.all(
      [48, 62].map(async (width) => ({
        name: `fixture-${width}.jpg`,
        mimeType: "image/jpeg",
        buffer: await sharp({ create: { width, height: 24, channels: 3, background: "#285566" } })
          .jpeg()
          .toBuffer(),
      })),
    ),
  );
  const longName = `${"W".repeat(39)}Z`;
  const created = page.waitForResponse(sceneWrite);
  await addScene(longName);
  const createdResponse = await created;
  assert.equal(createdResponse.status(), 201);
  const expectedOwner = await createdResponse.request().headerValue("X-Palette-Expected-Owner");
  assert.ok(expectedOwner);
  const firstScene = await createdResponse.json();
  const longButton = button(longName);
  await expect(longButton).toHaveAttribute("aria-pressed", "true");
  const fits = await longButton.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node.querySelector("[aria-label]") ?? node);
    return Array.from(range.getClientRects()).every((rect) => rect.right <= innerWidth);
  });
  assert.ok(fits, "320px scene text stays within the viewport");
  assert.equal((await owned("/api/items")).totalCount, 0);
  const firstCatalog = await owned("/api/scenes");
  const workScene = firstCatalog.scenes.find(({ name }) => name === "上班");
  assert.ok(firstCatalog.scenes.some(({ id }) => id === firstScene.id));
  await button("保存衣物").click();
  await expect(heading("带场景的衬衫")).toBeVisible();
  const { items } = await owned("/api/items");
  const itemPath = `/api/items/${items[0].id}`;
  const original = (await owned(itemPath)).item;
  assert.deepEqual(new Set(original.sceneIds), new Set([workScene.id, firstScene.id]));
  assert.equal(original.imageIds.length, 2);

  await openEdit("带场景的衬衫");
  await field("品牌").fill("填写中的品牌");
  await field("备注").fill("两行草稿\n保留图片顺序");
  await button("春").click();
  await button("新增场景").click();
  await button("创建并选用").click();
  await expect(page.getByRole("alert")).toContainText("请填写场景名称");
  const equivalent = longName
    .toLowerCase()
    .replace(/[a-z]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 0xfee0));
  await field("场景名称").fill(equivalent);
  await button("创建并选用").click();
  await expect(page.getByRole("alert")).toContainText("这个场景已存在");
  const beforeRemote = await owned("/api/scenes");
  await owned("/api/scenes", { revision: beforeRemote.revision, name: "另一端的场景" });
  await field("场景名称").fill("编辑旅行");
  const sceneEndpoint = `**${localApiPrefix}/api/scenes`;
  const failConflictRefresh = (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 503, json: { message: "fixture catalog unavailable" } })
      : route.continue();
  await page.route(sceneEndpoint, failConflictRefresh);
  const mismatch = page.waitForResponse(sceneWrite);
  await button("创建并选用").click();
  assert.equal((await mismatch).status(), 409);
  await expect(page.getByText("衣橱已更新，已保留你的输入")).toBeVisible();
  await expect(page.getByText("读取场景失败，已保留选择")).toBeVisible();
  await expect(field("场景名称")).toHaveValue("编辑旅行");
  await expect(field("品牌")).toHaveValue("填写中的品牌");
  await expect(button("创建并选用")).toBeDisabled();
  await page.unroute(sceneEndpoint, failConflictRefresh);
  await button("重新读取场景").click();
  await expect(button("另一端的场景")).toBeVisible();
  await expect(button("创建并选用")).toBeEnabled();

  const retried = page.waitForResponse(sceneWrite);
  await button("创建并选用").click();
  assert.equal((await retried).status(), 201);
  await expect(button("编辑旅行")).toHaveAttribute("aria-pressed", "true");
  const afterScene = (await owned("/api/scenes")).scenes.filter(({ name }) => name === "编辑旅行");
  assert.equal(afterScene.length, 1);
  assert.ok(!(await owned(itemPath)).item.sceneIds.includes(afterScene[0].id));
  await button("保存衣物").click();
  await button("刷新内容并保留输入").click();
  await expect(field("备注")).toHaveValue("两行草稿\n保留图片顺序");
  await button("保存衣物").click();
  await expect(heading("带场景的衬衫")).toBeVisible();
  await expect(page.getByText("编辑旅行", { exact: true })).toBeVisible();
  const edited = (await owned(itemPath)).item;
  assert.equal(edited.brand, "填写中的品牌");
  assert.equal(edited.notes, "两行草稿\n保留图片顺序");
  assert.deepEqual(edited.seasons, ["spring"]);
  assert.deepEqual(edited.imageIds, original.imageIds);
  assert.deepEqual(new Set(edited.sceneIds), new Set([...original.sceneIds, afterScene[0].id]));

  await openEdit("带场景的衬衫");
  const beforeConcurrentEdit = await owned("/api/scenes");
  await owned("/api/scenes", {
    revision: beforeConcurrentEdit.revision,
    name: "核对前的另一端变更",
  });
  await button("保存衣物").click();
  const refreshItem = button("刷新内容并保留输入");
  await expect(refreshItem).toBeEnabled();
  await addScene("只存场景不关联");
  await expect(button("核对前的另一端变更")).toBeVisible();

  let scenePosts = 0;
  let sceneReads = 0;
  let createdSceneId;
  const loseCreateResponseAndFirstRead = async (route) => {
    if (route.request().method() === "POST") {
      scenePosts++;
      const response = await route.fetch();
      assert.equal(response.status(), 201);
      ({ id: createdSceneId } = await response.json());
      await route.fulfill({ status: 503, json: { message: "fixture lost response" } });
    } else if (++sceneReads === 1) {
      await route.fulfill({ status: 503, json: { message: "fixture read unavailable" } });
    } else {
      await route.continue();
    }
  };
  await page.route(sceneEndpoint, loseCreateResponseAndFirstRead);
  await button("创建并选用").click();
  await expect(page.getByText("场景结果未确认，请重试")).toBeVisible();
  await expect(refreshItem).toBeDisabled();
  await button("核对创建结果").click();
  await expect(button("只存场景不关联")).toHaveAttribute("aria-pressed", "true");
  await expect(refreshItem).toBeEnabled();
  assert.equal(scenePosts, 1);
  assert.equal(sceneReads, 2);
  await page.unroute(sceneEndpoint, loseCreateResponseAndFirstRead);
  await button("返回衣物详情").click();
  await button("放弃并返回").click();
  const canceled = (await owned("/api/scenes")).scenes.filter(
    ({ name }) => name === "只存场景不关联",
  );
  assert.deepEqual(
    canceled.map(({ id }) => id),
    [createdSceneId],
  );
  assert.deepEqual((await owned(itemPath)).item.sceneIds, edited.sceneIds);
  console.log("真实写入后丢失响应：只重读未重发；取消编辑后账号留有唯一新场景 ID，衣物关联不变");
  await openEdit("带场景的衬衫");
  await button("新增场景").click();
  await field("场景名称").fill("换号后拒绝的名称");

  const other = await context.newPage();
  await other.goto(`${localWebOrigin}/#account`);
  await button("退出登录", other).click();
  await signIn(other, second);
  await expect(button("录入衣物", other)).toBeVisible();
  await expect(heading("编辑衣物")).toHaveCount(0);
  const blockedWrite = await other.request.post(`${localWebOrigin}${localApiPrefix}/api/scenes`, {
    headers: { Origin: localWebOrigin, "X-Palette-Expected-Owner": expectedOwner },
    data: { revision: 0, name: "换号后拒绝的名称" },
  });
  assert.equal(blockedWrite.status(), 401);
  async function secondOwned(path, input) {
    const response = await other.request.fetch(`${localWebOrigin}${localApiPrefix}${path}`, {
      method: input === undefined ? "GET" : "POST",
      headers: { Origin: localWebOrigin },
      data: input,
    });
    assert.ok(response.ok(), `second account ${path}: ${response.status()}`);
    return response.json();
  }
  const secondCatalog = await secondOwned("/api/bootstrap", {});
  assert.equal(secondCatalog.scenes.length, 4);
  let revision = secondCatalog.revision;
  for (let index = 0; index < 96; index++) {
    ({ revision } = await secondOwned("/api/scenes", { revision, name: `容量夹具 ${index + 1}` }));
  }
  await button("录入衣物", other).click();
  await expect(button("容量夹具 96", other)).toBeVisible();
  await expect(button("只存场景不关联", other)).toHaveCount(0);
  for (let index = 1; index <= 30; index++) {
    await button(`容量夹具 ${index}`, other).click();
  }
  await button("新增场景", other).click();
  await field("场景名称", other).fill("超出上限");
  await button("创建并选用", other).click();
  await expect(other.getByRole("alert")).toContainText("一件衣物最多可选 30 个场景");
  await button("容量夹具 1", other).click();
  await expect(other.getByRole("alert")).toHaveCount(0);
  await expect(field("场景名称", other)).toHaveValue("超出上限");
  await button("创建并选用", other).click();
  await expect(other.getByRole("alert")).toContainText("每个账户最多 100 个场景");
  assert.equal((await secondOwned("/api/scenes")).scenes.length, 100);
  assert.deepEqual(issues, []);
  console.log("NSH 320px 录入和编辑新建场景、关联读回、冲突重试、容量与换号验证通过");
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
