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
const versionOutfits = [];
revision = source.revision;
for (const [mode, name] of [
  ["unchecked", "重读下装候选"],
  ["draft", "核对快捷替换草稿"],
  ["stale-choice", "点击旧下装候选"],
  ["removed", "核对前移除替换候选"],
]) {
  const outfit = await api("/api/outfits", {
    revision,
    outfit: { name, itemIds: [a.id, b.id, c.id] },
  });
  versionOutfits.push({ id: outfit.id, name, mode });
  revision = outfit.revision;
}
const displacedOutfit = await api("/api/outfits", {
  revision,
  outfit: { name: "原成员已换部位", itemIds: [a.id, b.id, c.id] },
});
const canceledOutfit = await api("/api/outfits", {
  revision: displacedOutfit.revision,
  outfit: { name: "有效候选主动取消", itemIds: [a.id, b.id, c.id] },
});
const otherShoes = choices.get("shoes")[11];
const keptOutfit = await api("/api/outfits", {
  revision: canceledOutfit.revision,
  outfit: { name: "保留成员换了部位", itemIds: [a.id, b.id, otherShoes.id] },
});
const secondOriginal = choices.get("bottom")[2];
const canceledTwiceOutfit = await api("/api/outfits", {
  revision: keptOutfit.revision,
  outfit: { name: "取消后原成员再次变动", itemIds: [a.id, secondOriginal.id, c.id] },
});
const server = await serveWeb(dist);
const browser = await chromium.launch();

try {
  const context = await browser.newContext({ viewport: { width: 320, height: 730 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const button = (name, target = page) => target.getByRole("button", { name, exact: true });
  const typeControl = (target = page) =>
    target.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name, target = page) => target.getByRole("option", { name, exact: true });
  const saveButton = () => button(/保存(?:草稿|穿搭)/);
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
    const signedIn = target.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/api/auth/sign-in/email"),
    );
    await button("登录", target).click();
    assert.equal((await signedIn).status(), 204);
    await target.getByRole("heading", { name: "我的衣橱" }).waitFor();
  }

  async function readIds(id = source.id) {
    return (await api(`/api/outfits/${id}`)).outfit.items.map((item) => item.id);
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
  await saveButton().click();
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
  const limitNotice = page.getByRole("alert").filter({ hasText: "上装最多选 3 件" });
  await expect(limitNotice).toBeVisible();
  await expect(limitNotice).toBeInViewport();
  await expect(recent(topItems[9])).toHaveAttribute("aria-pressed", "false");
  await recent(topItems[11]).click();
  await expect(recent(topItems[11])).toHaveAttribute("aria-pressed", "false");
  await recent(topItems[9]).click();
  await button("保存草稿").click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(), [a.id, c.id, topItems[10].id, topItems[9].id]);

  const itemWindow = await context.newPage();
  async function moveType(item, option = "衬衫", expectedType = "top_shirt") {
    await itemWindow.goto(`${origin}/#item=${item.id}`);
    await expect(itemWindow.getByRole("heading", { name: item.name, exact: true })).toBeVisible();
    await button("编辑衣物", itemWindow).click();
    await typeControl(itemWindow).click();
    await typeOption(option, itemWindow).click();
    const patched = itemWindow.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" && response.url().endsWith(`/api/items/${item.id}`),
    );
    await button("保存衣物", itemWindow).click();
    const confirm = button("保存类型", itemWindow);
    const confirming = await Promise.race([
      patched.then(() => false),
      confirm.waitFor().then(() => true),
    ]);
    if (confirming) await confirm.click();
    assert.equal((await patched).status(), 200);
    assert.equal((await api(`/api/items/${item.id}`)).item.typeId, expectedType);
  }

  for (const [index, outfit] of versionOutfits.entries()) {
    const candidate = choices.get("bottom")[10 - index];
    await page.goto(`${origin}/#outfit=${outfit.id}`);
    await expect(page.getByRole("heading", { name: outfit.name, exact: true })).toBeVisible();
    await button("编辑穿搭").click();
    await button("最近下装").click();
    await expect(recent(candidate)).toBeVisible();
    if (outfit.mode === "draft" || outfit.mode === "removed") {
      await recent(candidate).click();
      await expect(recent(b)).toHaveAttribute("aria-pressed", "false");
    }
    await moveType(candidate);
    if (outfit.mode === "stale-choice") {
      await recent(candidate).click();
      await expect(recent(b)).toHaveAttribute("aria-pressed", "false");
    }
    const conflict = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().endsWith(`/api/outfits/${outfit.id}`),
    );
    await saveButton().click();
    assert.equal((await conflict).status(), 409);
    if (outfit.mode === "removed") {
      await button(`移除 ${candidate.name}`).click();
      await expect(saveButton()).toBeDisabled();
    }
    const refreshed = page.waitForResponse(
      (response) => recentCategory(new URL(response.url())) === "bottom" && response.ok(),
    );
    await button("读取最新内容").click();
    const refreshedItems = (await (await refreshed).json()).items;
    assert.ok(refreshedItems.some((item) => item.id === b.id));
    assert.ok(!refreshedItems.some((item) => item.id === candidate.id));
    await expect(recent(b)).toBeVisible();
    await expect(recent(candidate)).toHaveCount(0);
    assert.deepEqual(await readIds(outfit.id), [a.id, b.id, c.id]);
    if (outfit.mode !== "unchecked") {
      await expect(page.getByRole("alert").filter({ hasText: "快捷替换需要复核" })).toBeVisible();
      await expect(page.getByText("请完成快捷替换后再保存", { exact: true })).toBeVisible();
      await expect(saveButton()).toBeDisabled();
      if (outfit.mode !== "removed") await button(`移除 ${candidate.name}`).click();
      await expect(saveButton()).toBeDisabled();
      const guardedWrites = [];
      const track = (request) => {
        if (request.method() === "PATCH" && request.url().endsWith(`/api/outfits/${outfit.id}`)) {
          guardedWrites.push(request);
        }
      };
      page.on("request", track);
      await saveButton().press("Enter");
      page.off("request", track);
      assert.equal(guardedWrites.length, 0);
      assert.deepEqual(await readIds(outfit.id), [a.id, b.id, c.id]);
    }
    if (outfit.mode === "draft") {
      const secondCandidate = choices.get("bottom")[6];
      await recent(secondCandidate).click();
      await moveType(secondCandidate);
      const secondConflict = page.waitForResponse(
        (response) =>
          response.request().method() === "PATCH" &&
          response.url().endsWith(`/api/outfits/${outfit.id}`),
      );
      await saveButton().click();
      assert.equal((await secondConflict).status(), 409);
      await button("读取最新内容").click();
      await expect(page.getByRole("alert").filter({ hasText: "快捷替换需要复核" })).toBeVisible();
      await expect(saveButton()).toBeDisabled();
      await button(`移除 ${secondCandidate.name}`).click();
      await expect(saveButton()).toBeDisabled();
      assert.deepEqual(await readIds(outfit.id), [a.id, b.id, c.id]);

      await recent(d).click();
      await expect(saveButton()).toBeEnabled();
      await recent(d).click();
      await expect(saveButton()).toBeDisabled();
      await expect(page.getByRole("alert").filter({ hasText: "快捷替换需要复核" })).toBeVisible();
      assert.deepEqual(await readIds(outfit.id), [a.id, b.id, c.id]);
    }

    await recent(d).click();
    await saveButton().click();
    await expect(button("编辑穿搭")).toBeVisible();
    assert.deepEqual(await readIds(outfit.id), [a.id, c.id, d.id]);
  }
  await page.goto(`${origin}/#outfit=${canceledOutfit.id}`);
  await expect(page.getByRole("heading", { name: "有效候选主动取消", exact: true })).toBeVisible();
  await button("编辑穿搭").click();
  await button("最近下装").click();
  await recent(d).click();
  await recent(d).click();
  await moveType(choices.get("bottom")[4]);
  await saveButton().click();
  await button("读取最新内容").click();
  await expect(saveButton()).toBeEnabled();
  await saveButton().click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(canceledOutfit.id), [a.id, c.id]);

  await page.goto(`${origin}/#outfit=${keptOutfit.id}`);
  await expect(page.getByRole("heading", { name: "保留成员换了部位", exact: true })).toBeVisible();
  await button("编辑穿搭").click();
  await button("最近下装").click();
  await recent(d).click();
  await moveType(otherShoes, "包", "accessory_bag");
  await saveButton().click();
  await button("读取最新内容").click();
  await expect(saveButton()).toBeEnabled();
  await saveButton().click();
  await expect(button("编辑穿搭")).toBeVisible();
  assert.deepEqual(await readIds(keptOutfit.id), [a.id, otherShoes.id, d.id]);

  await page.goto(`${origin}/#outfit=${canceledTwiceOutfit.id}`);
  await expect(
    page.getByRole("heading", { name: "取消后原成员再次变动", exact: true }),
  ).toBeVisible();
  await button("编辑穿搭").click();
  await button("最近下装").click();
  await recent(d).click();
  await recent(d).click();
  await moveType(choices.get("bottom")[3]);
  await saveButton().click();
  await button("读取最新内容").click();
  await expect(saveButton()).toBeEnabled();
  await moveType(secondOriginal);
  await saveButton().click();
  await button("读取最新内容").click();
  await expect(page.getByRole("alert")).toContainText("穿搭已更新，已保留你的输入");
  await expect(saveButton()).toBeDisabled();
  assert.deepEqual(await readIds(canceledTwiceOutfit.id), [a.id, secondOriginal.id, c.id]);
  await button("返回").click();
  await button("放弃并返回").click();

  await page.goto(`${origin}/#outfit=${displacedOutfit.id}`);
  await expect(page.getByRole("heading", { name: "原成员已换部位", exact: true })).toBeVisible();
  await button("编辑穿搭").click();
  await button("最近下装").click();
  await expect(recent(b)).toHaveAttribute("aria-pressed", "true");
  await moveType(b);
  await recent(d).click();
  const displacedConflict = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().endsWith(`/api/outfits/${displacedOutfit.id}`),
  );
  await saveButton().click();
  assert.equal((await displacedConflict).status(), 409);
  await button("读取最新内容").click();
  await expect(page.getByRole("alert")).toContainText("穿搭已更新，已保留你的输入");
  await expect(saveButton()).toBeDisabled();
  assert.deepEqual(await readIds(displacedOutfit.id), [a.id, b.id, c.id]);
  await button("返回").click();
  await button("放弃并返回").click();
  await button("返回穿搭列表").click();
  await button("新建穿搭").click();
  await expect(recent(a)).toBeVisible();
  await moveType(choices.get("bottom")[5]);
  await button("鞋履").click();
  await expect(button(`添加 ${c.name}`)).toBeVisible();
  const renewedTop = page.waitForResponse(
    (response) => recentCategory(new URL(response.url())) === "top" && response.ok(),
  );
  await button(`添加 ${c.name}`).click();
  assert.ok((await (await renewedTop).json()).items.some((item) => item.id === a.id));
  await recent(a).click();
  await expect(recent(a)).toHaveAttribute("aria-pressed", "true");
  await expect(button(`移除 ${a.name}`)).toBeVisible();
  await button("返回").click();
  await button("放弃并返回").click();
  await itemWindow.close();
  await page.goto(`${origin}/#outfit=${source.id}`);
  // Release the old account's actual list only after the new account is visible.
  await button("编辑穿搭").click();
  // Let the local authentication window expire before opening the second session.
  await delay(61_000);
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
