import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localWebOrigin as origin } from "../src/web-account.js";
import { password } from "./local-accounts.mjs";
import { seedOutfit } from "./outfit-action-fixture.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const { api, first, second, imageId, jpeg } = await seedOutfit("快捷选衣夹具");
let { revision } = await api("/api/bootstrap", {});
const groups = [
  ["top", "上装", "top_shirt"],
  ["bottom", "下装", "bottom_trousers"],
  ["onepiece", "连体", "onepiece_dress"],
  ["shoes", "鞋履", "shoes_sneakers"],
  ["underwear", "内衣袜类", "underwear_socks"],
  ["accessory", "配饰", "accessory_bag"],
];
const choices = new Map();
for (const [category, label, typeId] of groups) {
  const items = [];
  for (let position = 1; position <= 13; position += 1) {
    const name = `测试${label} ${String(position).padStart(2, "0")}`;
    const created = await api("/api/items", {
      revision,
      item: { name, typeId, imageIds: category === "top" && position === 12 ? [imageId] : [] },
    });
    revision = created.revision;
    items.push({ id: created.id, name });
    await delay(2);
  }
  choices.set(category, items);
}
const [a, b, c, d] = [
  choices.get("top")[12],
  choices.get("bottom")[11],
  choices.get("shoes")[12],
  choices.get("bottom")[12],
];
const outfitName = "快捷选衣顺序";
const source = await api("/api/outfits", {
  revision,
  outfit: { name: outfitName, itemIds: [a.id, b.id, c.id] },
});
const server = await serveWeb(dist);
const browser = await chromium.launch();

try {
  const context = await browser.newContext({ viewport: { width: 320, height: 730 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const button = (name, target = page) => target.getByRole("button", { name, exact: true });
  const recent = (item) => button(`选用 ${item.name}`);
  const observed = new Map();
  const ownerHeaders = [];
  function recentCategory(url) {
    return url.pathname.endsWith("/api/items") && url.searchParams.get("limit") === "12"
      ? url.searchParams.get("category")
      : null;
  }
  page.on("response", async (response) => {
    const category = recentCategory(new URL(response.url()));
    if (!category || !response.ok()) return;
    try {
      const result = await response.json();
      observed.set(category, result.items);
      ownerHeaders.push(response.request().headers()["x-palette-expected-owner"]);
    } catch {
      // The category-switch regression intentionally aborts one response.
    }
  });

  async function holdRecent(category) {
    const received = Promise.withResolvers();
    const release = Promise.withResolvers();
    const released = Promise.withResolvers();
    await page.route(
      (url) => recentCategory(url) === category,
      async (route) => {
        try {
          const response = await route.fetch({ maxRetries: 0 });
          assert.equal(response.status(), 200);
          received.resolve();
          await release.promise;
          await route.fulfill({ response }).catch(() => {});
        } catch (error) {
          received.reject(error);
        } finally {
          released.resolve();
        }
      },
      { times: 1 },
    );
    return { received, release, released };
  }

  async function login(email, target = page) {
    await target.locator('input[aria-label="邮箱地址"]').fill(email);
    await target.locator('input[aria-label="密码"]').fill(password);
    await button("登录", target).click();
    await target.getByRole("heading", { name: "我的衣橱" }).waitFor();
  }

  async function readIds() {
    return (await api(`/api/outfits/${source.id}`)).outfit.items.map((item) => item.id);
  }

  async function checkCategory(category, label) {
    if (category !== "top") await button(`最近${label}`).click();
    const expected = choices.get(category).slice(1).reverse();
    await expect(recent(expected[0])).toBeVisible();
    await expect
      .poll(() => observed.get(category)?.map((item) => item.id))
      .toEqual(expected.map((item) => item.id));
    assert.ok(
      observed
        .get(category)
        .every((item, index, all) => index === 0 || all[index - 1].updatedAt > item.updatedAt),
    );
    await expect(recent(choices.get(category)[0])).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^选用 / })).toHaveCount(12);
    const farCard = recent(expected.at(-1));
    await farCard.scrollIntoViewIfNeeded();
    const bounds = await farCard.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
  }

  await page.goto(origin);
  await login(first);
  await button("穿搭").click();
  await button(outfitName).click();
  const preview = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(`/api/assets/${imageId}/content`),
  );
  await button("编辑穿搭").click();
  await expect(page.getByRole("heading", { name: "最近衣物" })).toBeVisible();
  const image = await preview;
  assert.equal(image.status(), 200);
  assert.ok(image.request().headers()["x-palette-expected-owner"]);
  assert.deepEqual(await (await context.request.get(image.url())).body(), jpeg);
  await expect(
    page.getByRole("img", { name: `${choices.get("top")[11].name}缩略图` }),
  ).toBeVisible();
  for (const [category, label] of groups) await checkCategory(category, label);
  assert.ok(ownerHeaders.length >= groups.length && ownerHeaders.every(Boolean));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

  const heldCategory = await holdRecent("onepiece");
  await button("最近连体").click();
  await heldCategory.received.promise;
  await button("最近鞋履").click();
  await expect(recent(c)).toBeVisible();
  heldCategory.release.resolve();
  await heldCategory.released.promise;
  await expect(recent(choices.get("onepiece")[12])).toHaveCount(0);

  await page.route(
    (url) => recentCategory(url) === "underwear",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await button("最近内衣袜类").click();
  await expect(page.getByText("无法读取最近衣物")).toBeVisible();
  await button("重试最近衣物").click();
  await expect(recent(choices.get("underwear")[12])).toBeVisible();

  await button("最近下装").click();
  await expect(recent(b)).toHaveAttribute("aria-pressed", "true");
  await recent(d).focus();
  await expect(recent(d)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(recent(d)).toHaveAttribute("aria-pressed", "true");
  await expect(recent(b)).toHaveAttribute("aria-pressed", "false");
  await button("下装").click();
  await expect(button(`已选 ${d.name}`)).toBeVisible();
  await button("保存穿搭").click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(), [a.id, c.id, d.id]);

  await button("编辑穿搭").click();
  await button("最近下装").click();
  await expect(recent(d)).toHaveAttribute("aria-pressed", "true");
  await recent(d).click();
  await expect(recent(d)).toHaveAttribute("aria-pressed", "false");
  await button("保存草稿").click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(), [a.id, c.id]);
  await button("编辑穿搭").click();
  const topItems = choices.get("top");
  await recent(topItems[11]).click();
  await recent(topItems[10]).click();
  await recent(topItems[9]).click();
  await expect(page.getByRole("alert")).toContainText("上装最多选 3 件");
  await expect(recent(topItems[9])).toHaveAttribute("aria-pressed", "false");
  await recent(topItems[11]).click();
  await expect(recent(topItems[11])).toHaveAttribute("aria-pressed", "false");
  await recent(topItems[9]).click();
  await button("保存草稿").click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(), [a.id, c.id, topItems[10].id, topItems[9].id]);

  // Release the old account's actual list only after the new account is visible.
  await button("编辑穿搭").click();
  const heldAccount = await holdRecent("accessory");
  await button("最近配饰").click();
  await heldAccount.received.promise;
  const switched = await context.newPage();
  await switched.goto(origin);
  await button("我的", switched).click();
  await button("退出登录", switched).click();
  await login(second, switched);
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  heldAccount.release.resolve();
  await heldAccount.released.promise;
  await expect(page.getByText("衣橱暂无衣物")).toBeVisible();
  await expect(page.getByRole("heading", { name: "最近衣物" })).toHaveCount(0);
  await button("穿搭").click();
  await button("新建穿搭").click();
  await expect(page.getByText("还没有这个部位的在用衣物")).toBeVisible();
  await expect(page.getByRole("button", { name: /^选用 / })).toHaveCount(0);
  console.log("六部位最近 12 件、快捷替换与取消、叠穿上限、成员顺序和换号隔离通过");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
