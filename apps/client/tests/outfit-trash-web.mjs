import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin as origin } from "../src/web-account.js";
import { password } from "./local-accounts.mjs";
import { seedOutfit } from "./outfit-action-fixture.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const name = "回收验证穿搭";
const { first, second, api, source, itemIds, imageId, jpeg } = await seedOutfit(name);
const outfitsURL = `${origin}${localApiPrefix}/api/outfits`;
const sourceURL = `${outfitsURL}/${source.id}`;
const deleteURL = `${sourceURL}/delete`;
const photoURL = `${origin}${localApiPrefix}/api/assets/${imageId}/content`;
const original = (await api(`/api/outfits/${source.id}`)).outfit;
const held = Promise.withResolvers();
const heldForSwitch = Promise.withResolvers();

const server = await serveWeb(dist);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const button = (label, target = page) => target.getByRole("button", { name: label, exact: true });
  const heading = (label, target = page) =>
    target.getByRole("heading", { name: label, exact: true });
  const dialog = page.getByRole("dialog", { name: "移入回收站" });
  const confirm = dialog.getByRole("button", { name: "确认移入回收站", exact: true });
  const fromCard = button(`移入回收站，${name}`);
  const fromDetail = button("移入回收站");
  const openPhoto = page.getByRole("img", { name: "穿搭效果图", exact: true });
  const posts = [];
  let beforeDeletion;

  async function login(email, target = page) {
    await target.locator('input[aria-label="邮箱地址"]').fill(email);
    await target.locator('input[aria-label="密码"]').fill(password);
    await button("登录", target).click();
    await expect(heading("我的衣橱", target)).toBeVisible();
  }
  function deleted() {
    return page.waitForResponse((r) => r.url() === deleteURL && r.request().method() === "POST");
  }
  async function backTo(hash) {
    const backDestination = await page.evaluate(async (targetHash) => {
      const entries = navigation.entries();
      const target = entries.findLast((entry) => new URL(entry.url).hash === targetHash);
      if (!target || target.index >= navigation.currentEntry.index) {
        throw new Error("Account address is missing from browser history");
      }
      const { committed } = navigation.traverseTo(target.key);
      return new URL((await committed).url).hash;
    }, hash);
    assert.equal(backDestination, hash);
  }
  async function checkTrash() {
    const { counts, batches } = await api("/api/trash/batches");
    assert.deepEqual(counts, { items: 0, outfits: 1 });
    assert.equal(batches.length, 1);
    assert.deepEqual(
      batches[0].entries.map(({ id, name, kind }) => ({ id, name, kind })),
      [{ id: source.id, name, kind: "outfit" }],
    );
    for (const id of itemIds) await api(`/api/items/${id}`);
    const photo = await context.request.get(photoURL);
    assert.equal(photo.status(), 200);
    assert.deepEqual(await photo.body(), jpeg);
    assert.equal((await context.request.get(sourceURL)).status(), 404);
  }
  async function failNextList() {
    await page.route(
      (url) => url.href.startsWith(`${outfitsURL}?filter=`),
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
  }
  async function checkListRetry() {
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(button(name)).toHaveCount(0);
    await button("刷新穿搭").click();
    await expect(button("全部 0")).toBeVisible();
  }
  async function restore() {
    await button("我的").click();
    await button("回收站").click();
    await button(`单项恢复 ${name}`).click();
    await button("确认恢复").click();
    await button("完成").click();
    await expect(page.getByText("回收站为空")).toBeVisible();
    await button("返回我的").click();
    await button("穿搭").click();
    await button(name).click();
    await expect(heading(name)).toBeVisible();
    await expect(openPhoto).toBeVisible();
    const { outfit } = await api(`/api/outfits/${source.id}`);
    assert.ok(outfit.updatedAt >= beforeDeletion.updatedAt);
    assert.deepEqual(outfit, {
      ...beforeDeletion,
      revision: outfit.revision,
      updatedAt: outfit.updatedAt,
    });
    assert.deepEqual(
      outfit.items.map(({ id }) => id),
      itemIds,
    );
    const photo = await context.request.get(photoURL);
    assert.deepEqual(await photo.body(), jpeg);
  }

  page.on("request", (request) => {
    if (request.url() === deleteURL && request.method() === "POST") posts.push(request);
  });
  await page.goto(origin);
  await login(first);
  await button("我的").click();
  const accountHash = new URL(page.url()).hash;
  assert.equal(accountHash, "#account");
  await button("穿搭").click();
  await fromCard.click();
  await expect(dialog.getByText(name, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  assert.equal(posts.length, 0);
  assert.equal((await api("/api/trash/batches")).counts.outfits, 0);
  assert.equal((await api(`/api/outfits/${source.id}`)).outfit.revision, original.revision);

  await fromCard.click();
  await expect(confirm).toBeEnabled();
  await api(`/api/outfits/${source.id}/favorite`, { revision: original.revision, favorite: true });
  ({ outfit: beforeDeletion } = await api(`/api/outfits/${source.id}`));
  const conflict = deleted();
  await confirm.click();
  assert.equal((await conflict).status(), 409);
  await expect(dialog.getByRole("alert")).toContainText("重新读取");
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: "重新读取穿搭", exact: true }).click();
  await expect(confirm).toBeEnabled();
  assert.equal(posts.length, 1);
  const submitted = Promise.withResolvers();
  await page.route(
    deleteURL,
    async (route) => {
      try {
        const written = await route.fetch({ maxRetries: 0 });
        assert.equal(written.status(), 200);
        submitted.resolve();
        await held.promise;
        await route.fulfill({ response: written });
      } catch (cause) {
        submitted.reject(cause);
      }
    },
    { times: 1 },
  );
  const address = page.url();
  const accepted = deleted().then(
    (response) => response.status(),
    () => 0,
  );
  await Promise.all([confirm.dblclick(), submitted.promise]);
  await backTo(accountHash);
  await expect(page).toHaveURL(address);
  await expect(dialog).toBeVisible();
  await failNextList();
  held.resolve();
  assert.equal(await accepted, 200);
  await checkListRetry();
  assert.equal(posts.length, 2);
  assert.equal(posts[0].postDataJSON().revision, original.revision);
  assert.ok(posts[1].postDataJSON().revision > original.revision);
  assert.equal((await context.request.get(deleteURL)).status(), 405);
  await checkTrash();
  await restore();

  await page.route(
    deleteURL,
    async (route) => {
      const written = await route.fetch({ maxRetries: 0 });
      assert.equal(written.status(), 200);
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await fromDetail.click();
  const lost = deleted();
  await confirm.dblclick();
  assert.equal((await lost).status(), 503);
  await expect(dialog.getByRole("alert")).toContainText("结果未确认");
  await expect(confirm).toBeDisabled();
  await failNextList();
  await backTo("#outfit");
  await expect(dialog).toHaveCount(0);
  await checkListRetry();
  assert.equal(posts.length, 3);
  await checkTrash();
  await restore();

  const committed = Promise.withResolvers();
  const released = Promise.withResolvers();
  await page.route(
    deleteURL,
    async (route) => {
      try {
        const written = await route.fetch({ maxRetries: 0 });
        assert.equal(written.status(), 200);
        committed.resolve();
        await heldForSwitch.promise;
        await route.fulfill({ response: written }).catch(() => {});
      } catch (cause) {
        committed.reject(cause);
      } finally {
        released.resolve();
      }
    },
    { times: 1 },
  );
  await fromDetail.click();
  await Promise.all([confirm.click(), committed.promise]);
  const other = await context.newPage();
  await other.goto(origin);
  await button("我的", other).click();
  await button("退出登录", other).click();
  await login(second, other);
  await expect(dialog).toHaveCount(0);
  await expect(heading("我的衣橱")).toBeVisible();
  heldForSwitch.resolve();
  await released.promise;
  await button("穿搭").click();
  await expect(button("全部 0")).toBeVisible();
  await expect(openPhoto).toHaveCount(0);
  assert.equal((await context.request.get(photoURL)).status(), 404);
  assert.equal((await context.request.get(sourceURL)).status(), 404);
  const owner = posts[3].headers()["x-palette-expected-owner"];
  assert.ok(owner);
  assert.equal(
    (
      await context.request.post(deleteURL, {
        headers: { Origin: origin, "X-Palette-Expected-Owner": owner },
        data: { revision: original.revision },
      })
    ).status(),
    401,
  );
  await button("我的").click();
  await button("回收站").click();
  await expect(page.getByText("回收站为空")).toBeVisible();
  assert.equal(posts.length, 4);
  assert.equal((await api("/api/trash/batches")).batches[0].entries[0].id, source.id);
  console.log("320px 穿搭回收站：列表和详情、取消、版本冲突、回执丢失、原套恢复及换号隔离通过");
} finally {
  held.resolve();
  heldForSwitch.resolve();
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
