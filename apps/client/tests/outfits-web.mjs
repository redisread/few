import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin as origin } from "../src/web-account.js";
import { account, origin as backend, password } from "./local-accounts.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked directory produced by nsh package --target web");
const first = await account();
const second = await account();

const signIn = await fetch(`${backend}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { Origin: backend, "Content-Type": "application/json" },
  body: JSON.stringify({ email: first, password, rememberMe: true }),
});
assert.equal(signIn.status, 200);
const cookie = signIn.headers
  .getSetCookie()
  .find((value) => value.startsWith("better-auth.session_token="))
  ?.split(";")[0];
assert.ok(cookie);
await signIn.body?.cancel();

async function api(path, body, method = body ? "POST" : "GET") {
  const response = await fetch(backend + path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: { Origin: backend, "Content-Type": "application/json", Cookie: cookie },
    redirect: "error",
  });
  assert.ok(response.ok, `${method} ${path}: ${response.status}`);
  return response.json();
}

let { revision, scenes } = await api("/api/bootstrap", {});
const scene = scenes[0];
assert.ok(scene);
const jpeg = await sharp({
  create: { width: 40, height: 20, channels: 3, background: "#567788" },
})
  .jpeg()
  .toBuffer();
const { id: topPhoto } = await api("/api/assets", {});
const uploaded = await fetch(`${backend}/api/assets/${topPhoto}/content`, {
  method: "PUT",
  headers: { Origin: backend, "Content-Type": "image/jpeg", Cookie: cookie },
  body: jpeg,
  redirect: "error",
});
assert.ok(uploaded.ok);
async function fixtureItem(name, typeId, fields = {}) {
  const item = await api("/api/items", { revision, item: { name, typeId, ...fields } });
  revision = item.revision;
  return item.id;
}
async function fixtureOutfit(name, itemIds = []) {
  const outfit = await api("/api/outfits", { revision, outfit: { name, itemIds } });
  revision = outfit.revision;
  return outfit.id;
}

const top = await fixtureItem("测试衬衫", "top_shirt", {
  seasons: ["spring"],
  sceneIds: [scene.id],
  imageIds: [topPhoto],
});
const secondTop = await fixtureItem("无场景衬衫", "top_shirt", { seasons: ["autumn"] });
await fixtureItem("测试卫衣", "top_sweatshirt", { seasons: ["autumn"] });
const clearedTop = await fixtureItem("曾用外套", "top_outerwear");
const pants = await fixtureItem("测试长裤", "bottom_trousers");
await fixtureItem("测试短裤", "bottom_shorts");
const shoes = await fixtureItem("测试鞋", "shoes_sneakers");
for (let index = 1; index <= 30; index++) {
  await fixtureItem(`配饰分页 ${index}`, "accessory_bag");
}
const newAccessory = await fixtureItem("测试配饰", "accessory_bag");
const staleAccessory = await fixtureItem("应从分页移除", "accessory_bag");
const earlier = await fixtureOutfit("较早的草稿");
for (let index = 1; index <= 20; index++) await fixtureOutfit(`分页草稿 ${index}`);
const clearedOutfit = await fixtureOutfit("已收藏的失效组合", [
  top,
  secondTop,
  clearedTop,
  pants,
  shoes,
]);
({ revision } = await api(`/api/outfits/${clearedOutfit}/favorite`, { revision, favorite: true }));
({ revision } = await api(`/api/items/${pants}/clearance`, {
  revision,
  clearedOn: "2026-11-30",
  disposition: "donated",
}));
({ revision } = await api(`/api/items/${clearedTop}/clearance`, {
  revision,
  clearedOn: "2026-11-30",
  disposition: "donated",
}));

const browser = await chromium.launch();
let server;
let page;
const errors = [];
const failedRequests = [];
try {
  server = await serveWeb(dist);
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => errors.push(error.message));
  let sessionReads = 0;
  let initialOwner;
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/api/auth/get-session")) sessionReads += 1;
    if (path.endsWith("/api/outfits")) {
      initialOwner ??= request.headers()["x-palette-expected-owner"];
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedRequests.push([
        response.request().method(),
        new URL(response.url()).pathname,
        response.status(),
      ]);
    }
  });

  const button = (name) => page.getByRole("button", { name, exact: true });
  const typeControl = () => page.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name) => page.getByRole("option", { name, exact: true });
  const text = (value) => page.getByText(value, { exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const nameInput = page.locator('input[aria-label="穿搭名称"]');

  async function login(email) {
    await page.locator('input[aria-label="邮箱地址"]').fill(email);
    await page.locator('input[aria-label="密码"]').fill(password);
    const signedIn = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/api/auth/sign-in/email"),
    );
    const [, response] = await Promise.all([button("登录").click(), signedIn]);
    assert.equal(response.status(), 204, "the fixture must sign in through the NSH proxy");
    await heading("我的衣橱").waitFor();
  }
  async function detail(name) {
    await button(name).click();
    await heading(name).waitFor();
  }

  await page.goto(origin);
  const wardrobeRead = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/api/items"),
  );
  await Promise.all([login(first), wardrobeRead]);
  await button("穿搭").click();
  await button("全部 22").waitFor();
  await page.goBack();
  await heading("我的衣橱").waitFor();
  const wardrobeHash = new URL(page.url()).hash;
  await button("录入衣物").click();
  const itemName = page.locator('input[aria-label="衣物名称"]');
  await itemName.fill("前进时应保留的草稿");
  await typeControl().click();
  await typeOption("衬衫").click();
  await page.goForward();
  await button("继续编辑").click();
  assert.equal(await itemName.inputValue(), "前进时应保留的草稿");
  await expect(typeControl()).toHaveValue("衬衫");
  assert.equal(new URL(page.url()).hash, wardrobeHash);
  await page.goBack();
  await button("放弃并返回").click();
  await button("全部 22").waitFor();
  assert.equal(await itemName.count(), 0);
  const beforeOutfits = sessionReads;
  assert.equal(await button("较早的草稿").count(), 0);
  await button("加载更多").click();
  await button("较早的草稿").waitFor();
  for (const name of ["分页草稿 20", "分页草稿 19", "分页草稿 18"]) {
    await detail(name);
    await button("返回穿搭列表").click();
  }
  assert.equal(sessionReads, beforeOutfits, "opening different outfits must not query get-session");
  assert.ok(initialOwner, "outfit requests include the owner precondition");
  await page.route(
    (url) => url.pathname.endsWith("/api/outfits") && url.searchParams.has("cursor"),
    async (route) => {
      const oldPage = await route.fetch();
      const stale = await oldPage.json();
      assert.ok(stale.outfits.some(({ id }) => id === earlier));
      await api(
        `/api/outfits/${earlier}`,
        {
          revision: stale.revision,
          outfit: { name: "更新后的早期草稿", itemIds: [] },
        },
        "PATCH",
      );
      await route.fulfill({ response: oldPage });
    },
    { times: 1 },
  );
  await button("加载更多").click();
  await button("更新后的早期草稿").waitFor();
  assert.equal(await button("较早的草稿").count(), 0);
  await button("收藏 1").click();
  await button("已收藏的失效组合").waitFor();
  await text("已清理：曾用外套、测试长裤").waitFor();
  assert.equal(await button("较早的草稿").count(), 0);
  await detail("已收藏的失效组合");
  await text("包含已清理衣物").waitFor();
  await text("测试长裤 · 已清理").waitFor();
  await text("另有 2 件").waitFor();
  await page.getByRole("img", { name: "测试衬衫主图" }).waitFor();
  const detailURL = page.url();
  await page.goBack();
  await button("刷新穿搭").waitFor();
  await page.goForward();
  await heading("已收藏的失效组合").waitFor();
  await page.reload();
  await heading("已收藏的失效组合").waitFor();
  assert.equal(page.url(), detailURL);
  assert.ok(new URL(detailURL).hash.startsWith("#outfit="));
  await button("编辑穿搭").click();
  await button("下装").click();
  await button("添加 测试短裤").click();
  await text("下装最多选 1 件，请先移除一件").waitFor();
  assert.equal(await button("添加 测试长裤").count(), 0);
  await button("移除 测试长裤").click();
  await button("移除 曾用外套").click();
  await button("添加 测试短裤").click();
  await button("保存穿搭").click();
  await heading("已收藏的失效组合").waitFor();
  await text("有效").waitFor();
  await text("已收藏").waitFor();
  assert.equal(await text("测试长裤 · 已清理").count(), 0);

  await button("返回穿搭列表").click();
  await button("新建穿搭").click();
  await button("配饰").click();
  await button("添加 应从分页移除").waitFor();
  await page.route(
    (url) => url.pathname.endsWith("/api/items") && url.searchParams.has("cursor"),
    async (route) => {
      const oldPage = await route.fetch();
      assert.equal(oldPage.status(), 200);
      ({ revision } = await api("/api/bootstrap", {}));
      const staleRevision = (await oldPage.json()).revision;
      assert.equal(staleRevision, revision);
      await api(`/api/items/${staleAccessory}/clearance`, {
        revision,
        clearedOn: "2026-11-30",
        disposition: "donated",
      });
      await route.fulfill({ response: oldPage });
    },
    { times: 1 },
  );
  const refreshed = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith("/api/items") &&
      url.searchParams.get("category") === "accessory" &&
      !url.searchParams.has("cursor")
    );
  });
  await button("加载更多").click();
  assert.equal((await refreshed).status(), 200);
  await button("添加 应从分页移除").waitFor({ state: "detached" });
  await nameInput.fill("两用组合");
  await button("上装").click();
  await button("选衣筛选").click();
  await button("春").click();
  await button("添加 测试衬衫").waitFor();
  assert.equal(await button("添加 无场景衬衫").count(), 0);
  await button("秋").click();
  await button("添加 无场景衬衫").waitFor();
  assert.equal(await button("春").getAttribute("aria-pressed"), "true");
  assert.equal(await button("秋").getAttribute("aria-pressed"), "true");
  await button("衬衫").click();
  await button("添加 无场景衬衫").waitFor();
  assert.equal(await button("添加 测试卫衣").count(), 0);
  await button("读取场景").click();
  await button(scene.name).click();
  await button("添加 测试衬衫").waitFor();
  assert.equal(await button("添加 无场景衬衫").count(), 0);
  await button("清空季节").click();
  await button("添加 测试衬衫").click();
  assert.equal(await button(scene.name).getAttribute("aria-pressed"), "true");
  await page.getByText(/^还缺：/).waitFor();
  await button("返回").click();
  await button("继续编辑").click();
  assert.equal(await nameInput.inputValue(), "两用组合");
  await button("已选 测试衬衫").waitFor();

  const picker = page.waitForEvent("filechooser");
  await button("选择效果图").click();
  await (await picker).setFiles({ name: "look.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByRole("img", { name: "待保存的穿搭效果图" }).waitFor();
  await button("保存草稿").click();
  await heading("两用组合").waitFor();
  await text("草稿").waitFor();
  const privateImage = page.getByRole("img", { name: "穿搭效果图" });
  await privateImage.waitFor();
  const list = await api("/api/outfits?filter=draft");
  const created = list.outfits.find(({ name }) => name === "两用组合");
  assert.ok(created?.imageId);

  await button("编辑穿搭").click();
  await nameInput.fill("本地未保存编辑");
  await button("鞋履").click();
  await button("添加 测试鞋").click();
  ({ revision } = await api("/api/bootstrap", {}));
  await fixtureOutfit("另一套搭配");
  await button("保存草稿").click();
  await button("读取最新内容").click();
  await button("保存草稿").click();
  await heading("本地未保存编辑").waitFor();
  await privateImage.waitFor();
  assert.equal((await api(`/api/outfits/${created.id}`)).outfit.imageId, created.imageId);

  await button("编辑穿搭").click();
  await nameInput.fill("客户端另一版");
  ({ revision } = await api("/api/bootstrap", {}));
  await api(
    `/api/outfits/${created.id}`,
    {
      revision,
      outfit: { name: "其他端更新", itemIds: [top, shoes], imageId: created.imageId },
    },
    "PATCH",
  );
  const stalePatch = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().endsWith(`/api/outfits/${created.id}`),
  );
  await button("保存草稿").click();
  assert.equal((await stalePatch).status(), 409);
  await button("读取最新内容").click();
  await text("穿搭已更新，已保留你的输入").waitFor();
  const { outfit: serverVersion } = await api(`/api/outfits/${created.id}`);
  assert.equal(serverVersion.name, "其他端更新");
  assert.deepEqual(
    serverVersion.items.map(({ id }) => id),
    [top, shoes],
  );
  assert.equal(serverVersion.imageId, created.imageId);
  assert.equal(await nameInput.inputValue(), "客户端另一版");
  assert.equal(await button("保存草稿").getAttribute("aria-disabled"), "true");
  await button("上装").click();
  await button("已选 测试衬衫").waitFor();
  await text("穿搭已更新，已保留你的输入").waitFor();
  await button("返回").click();
  await button("放弃并返回").click();
  await heading("其他端更新").waitFor();

  await button("编辑穿搭").click();
  await button("配饰").click();
  await button("添加 测试配饰").click();
  ({ revision } = await api("/api/bootstrap", {}));
  await api(`/api/items/${newAccessory}/clearance`, {
    revision,
    clearedOn: "2026-11-30",
    disposition: "donated",
  });
  await button("保存草稿").click();
  await button("读取最新内容").click();
  assert.equal((await api(`/api/items/${newAccessory}`)).item.cleared, true);
  await text("部分新选衣物已不可用，请移除后重新选择").waitFor();
  await text("已不可选，请移除").waitFor();
  assert.equal(await button("保存草稿").getAttribute("aria-disabled"), "true");
  await button("移除 测试配饰").click();
  await button("保存草稿").click();
  await heading("其他端更新").waitFor();
  await button("我的").click();
  await button("退出登录").click();
  await login(second);
  await button("穿搭").click();
  await text("此筛选暂无穿搭").waitFor();
  assert.equal(await privateImage.count(), 0);
  const stale = await page.evaluate(
    async ({ prefix, owner }) => {
      const headers = { "x-palette-expected-owner": owner, "Content-Type": "application/json" };
      const fresh = await fetch(`${prefix}/api/outfits`).then((response) => response.json());
      const read = await fetch(`${prefix}/api/outfits`, { headers });
      const write = await fetch(`${prefix}/api/outfits`, {
        method: "POST",
        headers,
        body: JSON.stringify({ revision: fresh.revision, outfit: { name: "旧请求", itemIds: [] } }),
      });
      const after = await fetch(`${prefix}/api/outfits`).then((response) => response.json());
      return { read: read.status, write: write.status, beforeRevision: fresh.revision, after };
    },
    { prefix: localApiPrefix, owner: initialOwner },
  );
  assert.equal(stale.read, 401);
  assert.equal(stale.write, 401);
  assert.equal(stale.after.revision, stale.beforeRevision);
  assert.deepEqual(stale.after.outfits, []);
  for (const path of [`outfits/${created.id}`, `assets/${created.imageId}/content`]) {
    assert.equal((await page.request.get(`${origin}${localApiPrefix}/api/${path}`)).status(), 404);
  }
  assert.deepEqual(errors, []);
  console.log("NSH 穿搭分页、收藏/失效、缺件、效果图、版本冲突与换号隔离通过");
} catch (cause) {
  throw new Error(
    `Outfit flow failed; HTTP errors: ${JSON.stringify(failedRequests)}; page errors: ${JSON.stringify(errors)}; alerts: ${JSON.stringify(await page?.getByRole("alert").allTextContents())}`,
    { cause },
  );
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
