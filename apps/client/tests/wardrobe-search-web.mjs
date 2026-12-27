import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localWebOrigin as origin } from "../src/web-account.js";
import { password } from "./local-accounts.mjs";
import { seedOutfit } from "./outfit-action-fixture.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const { api, first, second } = await seedOutfit("筛选测试穿搭");
let { revision } = await api("/api/bootstrap", {});
const scene = await api("/api/scenes", { revision, name: "合成排练" });
const longSceneName = "W".repeat(40);
({ revision } = await api("/api/scenes", { revision: scene.revision, name: longSceneName }));

async function create(item) {
  ({ revision } = await api("/api/items", { revision, item }));
}

for (let i = 1; i <= 31; i++) {
  await create({
    name: `组合衬衫 ${i}`,
    brand: "青竹",
    typeId: "top_shirt",
    sceneIds: [scene.id],
    seasons: [i % 2 ? "spring" : "summer"],
  });
}
await create({
  name: "组合长裤",
  colorName: "青竹",
  typeId: "bottom_trousers",
  sceneIds: [scene.id],
  seasons: ["spring"],
});
await create({ name: "场景外衬衫", brand: "青竹", typeId: "top_shirt", seasons: ["winter"] });

await create({ name: "A..B 其他上装", typeId: "top_other" });

const server = await serveWeb(dist);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const wardrobeResponses = [];
  const listOwnerHeaders = [];
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      /\/api\/(items|scenes)$/.test(new URL(request.url()).pathname)
    ) {
      listOwnerHeaders.push(request.headers()["x-palette-expected-owner"]);
    }
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (/\/api\/(items|scenes|auth\/get-session)$/.test(url.pathname)) {
      wardrobeResponses.push([response.status(), url.pathname, url.search]);
    }
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const searchBox = page.getByRole("textbox", { name: "搜索衣物" });

  async function login(email) {
    await page.getByRole("textbox", { name: "邮箱地址" }).fill(email);
    await page.locator('input[aria-label="密码"]').fill(password);
    await button("登录").click();
    await page.getByRole("heading", { name: "我的衣橱" }).waitFor();
  }

  function itemResponse(fields, { paginated = false } = {}) {
    return page
      .waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname.endsWith("/api/items") &&
          url.searchParams.has("cursor") === paginated &&
          Object.entries(fields).every(([key, value]) => url.searchParams.get(key) === value)
        );
      })
      .catch((cause) => {
        throw new Error(
          `Missing clothing response for ${JSON.stringify(fields)}. Received ${JSON.stringify(wardrobeResponses)}`,
          { cause },
        );
      });
  }

  await page.goto(origin);
  await login(first);
  await expect(button("场景外衬衫")).toBeVisible();
  async function hasFocusBorder(target) {
    const pixels = await sharp(await target.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer();
    for (let i = 0; i < pixels.length; i += 3) {
      if (pixels[i] === 18 && pixels[i + 1] === 138 && pixels[i + 2] === 118) return true;
    }
    return false;
  }
  const searchFrame = searchBox.locator("..");
  assert.equal(await hasFocusBorder(searchFrame), false);
  assert.equal(await hasFocusBorder(button("筛选")), false);
  await searchBox.focus();
  await expect(searchBox).toBeFocused();
  await expect.poll(() => hasFocusBorder(searchFrame)).toBe(true);
  await page.keyboard.press("Tab");
  await expect(button("搜索")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("筛选")).toBeFocused();
  await expect.poll(() => hasFocusBorder(button("筛选"))).toBe(true);
  await page.keyboard.press("Enter");
  await button("春").click();
  await button("夏").click();
  await expect(button("春")).toContainText("已选 春");
  await expect(button("夏")).toContainText("已选 夏");
  const seasonsOnly = itemResponse({
    q: null,
    scene: null,
    category: null,
    type: null,
    season: "spring,summer",
  });
  await button("应用筛选").click();
  assert.equal((await (await seasonsOnly).json()).totalCount, 32);
  await expect(button("组合长裤")).toBeVisible();
  await expect(button("第一层衬衫")).toHaveCount(0);
  await button("筛选").click();
  await button("不限季节").click();
  const noSeasons = itemResponse({ season: null });
  await button("应用筛选").click();
  assert.equal((await (await noSeasons).json()).totalCount, 38);
  await expect(button("场景外衬衫")).toBeVisible();

  await button("筛选").click();
  const longScene = button(longSceneName);
  await expect(longScene).toBeVisible();
  const longSceneBox = await longScene.boundingBox();
  assert.ok(
    longSceneBox && longSceneBox.x + longSceneBox.width <= 320,
    "long scene fits the viewport",
  );
  await button("合成排练").click();
  await expect(button("合成排练")).toHaveAttribute("aria-pressed", "true");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    ),
  );
  const sceneOnly = itemResponse({ q: null, scene: scene.id, category: null, type: null });
  await button("应用筛选").click();
  assert.equal((await (await sceneOnly).json()).totalCount, 32);
  await expect(button("组合长裤")).toBeVisible();
  await expect(button("场景外衬衫")).toHaveCount(0);

  await searchBox.fill("青竹");
  const searched = itemResponse({ q: "青竹", scene: scene.id });
  await button("搜索").click();
  assert.equal((await (await searched).json()).totalCount, 32);

  const nextPage = itemResponse({ q: "青竹", scene: scene.id }, { paginated: true });
  await button("加载更多").click();
  assert.equal((await (await nextPage).json()).items.length, 2);
  await expect(page.getByRole("button", { name: /^组合衬衫 / })).toHaveCount(31);

  await button("筛选").click();
  await button("衬衫").click();
  await button("春").click();
  await button("夏").click();
  const combined = itemResponse({
    q: "青竹",
    scene: scene.id,
    type: "top_shirt",
    category: null,
    season: "spring,summer",
  });
  await button("应用筛选").click();
  assert.equal((await (await combined).json()).totalCount, 31);
  await expect(page.getByRole("button", { name: /^组合衬衫 / })).toHaveCount(30);
  await expect(button("组合长裤")).toHaveCount(0);
  await create({ name: "不同查询的新衣物", typeId: "top_shirt" });
  const reloaded = itemResponse({ q: "青竹", scene: scene.id, type: "top_shirt" });
  await button("加载更多").click();
  assert.equal((await (await reloaded).json()).revision, revision);
  await expect(page.getByRole("button", { name: /^组合衬衫 / })).toHaveCount(30);
  await expect(button("不同查询的新衣物")).toHaveCount(0);

  await page
    .getByRole("button", { name: /^组合衬衫 / })
    .first()
    .click();
  await button("返回衣橱").click();
  await expect(searchBox).toHaveValue("青竹");
  await expect(page.getByRole("button", { name: /^组合衬衫 / })).toHaveCount(30);

  await button("筛选").click();
  await button("下装").click();
  const changedCategory = itemResponse({
    q: "青竹",
    scene: scene.id,
    category: "bottom",
    type: null,
  });
  await button("应用筛选").click();
  assert.equal((await (await changedCategory).json()).totalCount, 1);
  await expect(button("组合长裤")).toBeVisible();

  await button("筛选").click();
  await button("重置筛选").click();
  const reset = itemResponse({ q: "青竹", season: null, type: null, scene: null });
  await button("应用筛选").click();
  assert.equal((await (await reset).json()).totalCount, 33);
  await page.route(
    (url) =>
      url.pathname.endsWith("/api/items") && url.searchParams.get("q") === "没有匹配的合成词",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await searchBox.fill("没有匹配的合成词");
  const failed = itemResponse({ q: "没有匹配的合成词" });
  await button("搜索").click();
  assert.equal((await failed).status(), 503);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(button("组合长裤")).toHaveCount(0);
  await button("刷新衣橱").click();
  await expect(page.getByText("没有符合条件的衣物")).toBeVisible();
  await button("筛选").click();
  await button("上装").click();
  await expect(button("上装")).toContainText("已选 上装");
  await button("清除筛选").click();
  await expect(page.getByRole("heading", { name: "筛选衣物" })).toHaveCount(0);
  await button("筛选").click();
  await expect(button("全部大类")).toHaveAttribute("aria-pressed", "true");
  await button("取消筛选").focus();
  await page.keyboard.press("Enter");
  await expect(button("筛选")).toBeFocused();
  await expect(button("筛选")).toHaveAttribute("aria-expanded", "false");
  await expect(searchBox).toHaveValue("");
  await expect(button("场景外衬衫")).toBeVisible();

  await searchBox.fill("场景外衬衫");
  const searchedByName = itemResponse({ q: "场景外衬衫" });
  await button("搜索").click();
  assert.equal((await (await searchedByName).json()).totalCount, 1);
  await expect(button("场景外衬衫")).toBeVisible();

  await searchBox.fill("A..B");
  const dotted = itemResponse({ q: "A..B" });
  await button("搜索").click();
  assert.equal((await (await dotted).json()).totalCount, 1);
  await button("筛选").click();
  await button("上装 · 其他").click();
  const otherType = itemResponse({ q: "A..B", type: "top_other", category: null });
  await button("应用筛选").click();
  assert.equal((await (await otherType).json()).totalCount, 1);
  await expect(button("A..B 其他上装")).toBeVisible();
  const firstOwner = listOwnerHeaders[0];
  assert.ok(firstOwner && listOwnerHeaders.every((owner) => owner === firstOwner));

  await button("我的").click();
  await button("退出登录").click();
  await login(second);
  await expect(searchBox).toHaveValue("");
  await expect(page.getByText("衣橱暂无衣物")).toBeVisible();
  await expect(button("A..B 其他上装")).toHaveCount(0);
  await button("筛选").click();
  await expect(button("全部类型")).toHaveAttribute("aria-pressed", "true");
  const secondOwner = listOwnerHeaders.at(-1);
  assert.ok(secondOwner && secondOwner !== firstOwner);
  console.log("衣橱搜索、组合筛选、分页重置、详情返回与换号隔离通过");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
