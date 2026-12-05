import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin as origin } from "../src/web-account.js";
import { account, origin as backend, password } from "./local-accounts.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const first = await account();
const second = await account();
const signIn = await fetch(`${backend}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { Origin: backend, "Content-Type": "application/json" },
  body: JSON.stringify({ email: first, password, rememberMe: true }),
  redirect: "error",
});
assert.equal(signIn.status, 200);
const cookie = signIn.headers
  .getSetCookie()
  .find((value) => value.startsWith("better-auth.session_token="))
  ?.split(";")[0];
assert.ok(cookie);
await signIn.body?.cancel();

async function api(path, body) {
  const response = await fetch(backend + path, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: { Origin: backend, "Content-Type": "application/json", Cookie: cookie },
    redirect: "error",
  });
  assert.ok(response.ok, `${path}: ${response.status}`);
  return response.json();
}

let { revision } = await api("/api/bootstrap", {});
const jpeg = await sharp({
  create: { width: 37, height: 23, channels: 3, background: "#45678a" },
})
  .jpeg()
  .toBuffer();
const { id: imageId } = await api("/api/assets", {});
const upload = await fetch(`${backend}/api/assets/${imageId}/content`, {
  method: "PUT",
  headers: { Origin: backend, "Content-Type": "image/jpeg", Cookie: cookie },
  body: jpeg,
  redirect: "error",
});
assert.equal(upload.status, 200);
await upload.body?.cancel();

const itemIds = [];
for (const [name, typeId] of [
  ["第二层衬衫", "top_shirt"],
  ["第一层衬衫", "top_shirt"],
  ["合成试穿长裤", "bottom_trousers"],
  ["合成试穿鞋", "shoes_sneakers"],
]) {
  const item = await api("/api/items", {
    revision,
    item: { name, typeId, imageIds: itemIds.length ? [] : [imageId] },
  });
  revision = item.revision;
  itemIds.push(item.id);
}
const name = "合成通勤穿搭";
const source = await api("/api/outfits", { revision, outfit: { name, itemIds, imageId } });
const sourceURL = `${origin}${localApiPrefix}/api/outfits/${source.id}`;
const favoriteURL = `${sourceURL}/favorite`;
const copyURL = `${sourceURL}/copy`;
const photoURL = `${origin}${localApiPrefix}/api/assets/${imageId}/content`;
const copyName = `${name}（副本）`;
const copyFromCard = `复制穿搭，${name}`;
const pendingResponse = Promise.withResolvers();
const droppedResponse = Promise.withResolvers();
const accountSwitchResponse = Promise.withResolvers();

const server = await serveWeb(dist);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const button = (label) => page.getByRole("button", { name: label, exact: true });
  const heading = (label) => page.getByRole("heading", { name: label, exact: true });
  async function login(email, target = page) {
    await target.locator('input[aria-label="邮箱地址"]').fill(email);
    await target.locator('input[aria-label="密码"]').fill(password);
    const signedIn = target.waitForResponse((r) =>
      new URL(r.url()).pathname.endsWith("/api/auth/sign-in/email"),
    );
    await target.getByRole("button", { name: "登录", exact: true }).click();
    assert.equal((await signedIn).status(), 204);
    await target.getByRole("heading", { name: "我的衣橱", exact: true }).waitFor();
  }
  function postResponse(url) {
    return page.waitForResponse((r) => r.url() === url && r.request().method() === "POST");
  }

  await page.goto(origin);
  await login(first);
  await button("穿搭").click();
  await button("全部 1").waitFor();
  let favoritePosts = 0;
  let copyPosts = 0;
  let owner;

  page.on("request", (r) => {
    if (r.method() !== "POST") return;
    if (r.url() === favoriteURL) favoritePosts += 1;
    if (r.url() === copyURL) {
      copyPosts += 1;
      owner ??= r.headers()["x-palette-expected-owner"];
    }
  });
  const saved = postResponse(favoriteURL);
  await button(`收藏穿搭，${name}`).dblclick();
  assert.equal((await saved).status(), 200);
  await button("收藏 1").click();
  await expect(button(name)).toBeVisible();
  assert.equal(favoritePosts, 1, "repeated click only posts once");
  await button(name).click();
  await heading(name).waitFor();
  await expect(page.getByRole("img", { name: "穿搭效果图", exact: true })).toBeVisible();

  await page.route(
    favoriteURL,
    async (route) => {
      const stored = await route.fetch({ maxRetries: 0 });
      assert.equal(stored.status(), 200);
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  const lost = postResponse(favoriteURL);
  await button("取消收藏").click();
  assert.equal((await lost).status(), 503, "frontend gets an error after actual Worker success");
  await expect(page.getByRole("alert")).toContainText("收藏操作的结果未确认");
  await expect(button("收藏穿搭")).toBeEnabled();
  await button("返回穿搭列表").click();
  await expect(button("收藏 0")).toBeVisible();
  await expect(button(name)).toHaveCount(0);
  assert.equal((await api(`/api/outfits/${source.id}`)).outfit.isFavorite, false);
  assert.equal(favoritePosts, 2);
  assert.equal((await context.request.get(favoriteURL)).status(), 405);
  await button("全部 1").click();
  await expect(button(copyFromCard)).toBeEnabled();
  const { outfit: beforeConcurrency } = await api(`/api/outfits/${source.id}`);
  await api(`/api/outfits/${source.id}/favorite`, {
    revision: beforeConcurrency.revision,
    favorite: true,
  });
  const rejected = postResponse(copyURL);
  await button(copyFromCard).click();
  assert.equal((await rejected).status(), 409);
  await expect(page.getByRole("alert")).toContainText("衣橱已有更新");
  await expect(button(`取消收藏，${name}`)).toBeEnabled();
  assert.equal((await api("/api/outfits")).counts.total, 1);

  const { outfit: original } = await api(`/api/outfits/${source.id}`);
  const copied = postResponse(copyURL);
  await button(copyFromCard).dblclick();
  const reply = await copied;
  assert.equal(reply.status(), 201);
  const { id: copyId } = await reply.json();
  assert.notEqual(copyId, source.id);
  await expect(heading(copyName)).toBeVisible();
  assert.equal(new URL(page.url()).hash, `#outfit=${copyId}`);
  await expect(page.getByRole("img", { name: "穿搭效果图", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "第二层衬衫主图", exact: true })).toBeVisible();
  assert.equal(copyPosts, 2, "the rejected version and one confirmed copy");

  async function checkCopy(id) {
    const { outfit } = await api(`/api/outfits/${id}`);
    assert.equal(outfit.id, id);
    assert.equal(outfit.name, copyName);
    assert.equal(outfit.isFavorite, false);
    assert.equal(outfit.imageId, imageId);
    assert.deepEqual(
      outfit.items.map((item) => item.id),
      itemIds,
    );
    assert.equal(outfit.status, original.status);
  }
  await checkCopy(copyId);
  const { outfit: unchanged } = await api(`/api/outfits/${source.id}`);
  assert.deepEqual(unchanged, { ...original, revision: unchanged.revision });
  const photo = await context.request.get(photoURL);
  assert.equal(photo.status(), 200);
  assert.deepEqual(await photo.body(), jpeg);

  await button("返回穿搭列表").click();
  await button("收藏 1").click();
  assert.equal(await button(copyName).count(), 0, "copy does not inherit favorite");
  const listAddress = page.url();
  await button(name).click();
  await heading(name).waitFor();
  const sourceAddress = page.url();
  const committedCopy = Promise.withResolvers();
  let lostCopyId;
  await page.route(
    copyURL,
    async (route) => {
      try {
        const stored = await route.fetch({ maxRetries: 0 });
        assert.equal(stored.status(), 201);
        lostCopyId = (await stored.json()).id;
        committedCopy.resolve();
        await droppedResponse.promise;
        await route.fulfill({ status: 503 });
      } catch (cause) {
        committedCopy.reject(cause);
        await route.abort().catch(() => {});
      }
    },
    { times: 1 },
  );
  await Promise.all([button("复制穿搭").dblclick(), committedCopy.promise]);
  await page.goBack();
  await expect(page).toHaveURL(listAddress);
  await expect(button("刷新穿搭")).toBeVisible();
  const lostCopy = postResponse(copyURL);
  droppedResponse.resolve();
  assert.equal((await lostCopy).status(), 503);
  await expect(page.getByRole("alert")).toContainText("复制结果未确认");
  await expect(button("全部 3")).toHaveAttribute("aria-pressed", "true");
  await expect(button(copyName)).toHaveCount(2);
  assert.notEqual(lostCopyId, copyId);
  assert.notEqual(lostCopyId, source.id);
  await checkCopy(lostCopyId);
  await expect(button(copyFromCard)).toBeDisabled();
  await page.goForward();
  await expect(page).toHaveURL(sourceAddress);
  await expect(button("复制穿搭")).toBeDisabled();
  assert.equal(copyPosts, 3, "no retry after the real copy response was dropped");
  await button("返回穿搭列表").click();
  await button("衣橱").click();
  await heading("我的衣橱").waitFor();
  await button("穿搭").click();
  await expect(button("全部 3")).toHaveAttribute("aria-pressed", "true");
  await expect(button(copyFromCard)).toBeDisabled();
  await button("已核对副本").click();
  await expect(button(copyFromCard)).toBeEnabled();
  assert.equal(copyPosts, 3, "acknowledgement does not submit a copy");

  async function holdNextCopy(gate) {
    const stored = Promise.withResolvers();
    const released = Promise.withResolvers();
    await page.route(
      copyURL,
      async (route) => {
        try {
          const committed = await route.fetch({ maxRetries: 0 });
          assert.equal(committed.status(), 201);
          stored.resolve((await committed.json()).id);
          await gate;
          // Both scenarios intentionally let the browser cancel delivery.
          await route.fulfill({ response: committed }).catch(() => {});
        } catch (cause) {
          stored.reject(cause);
        } finally {
          released.resolve();
        }
      },
      { times: 1 },
    );
    return { stored: stored.promise, released: released.promise };
  }

  const leaving = await holdNextCopy(pendingResponse.promise);
  await button("衣橱").click();
  await heading("我的衣橱").waitFor();
  const wardrobeAddress = page.url();
  await button("穿搭").click();
  const [, lateId] = await Promise.all([button(copyFromCard).click(), leaving.stored]);
  await page.goBack();
  await expect(page).toHaveURL(wardrobeAddress);
  await expect(heading("我的衣橱")).toBeVisible();
  await page.goForward();
  await expect(button(copyFromCard)).toBeDisabled();
  pendingResponse.resolve();
  await leaving.released;
  await expect(button("全部 4")).toBeVisible();
  await button("已核对副本").click();
  await button(name).click();
  await expect(heading(name)).toBeVisible();

  const switching = await holdNextCopy(accountSwitchResponse.promise);
  const [, switchedId] = await Promise.all([button("复制穿搭").click(), switching.stored]);
  await expect(heading(name)).toBeVisible();
  assert.equal(new URL(page.url()).hash, `#outfit=${source.id}`);
  const canceled = page.waitForEvent(
    "requestfailed",
    (request) => request.url() === copyURL && request.method() === "POST",
  );
  const [canceledWrite] = await Promise.all([
    canceled,
    (async () => {
      const otherTab = await context.newPage();
      const otherButton = (label) => otherTab.getByRole("button", { name: label, exact: true });
      await otherTab.goto(origin);
      await otherButton("我的").click();
      await otherButton("退出登录").click();
      await login(second, otherTab);
    })(),
  ]);
  assert.match(canceledWrite.failure()?.errorText ?? "", /ERR_ABORTED/);
  accountSwitchResponse.resolve();
  await switching.released;
  await expect(heading("我的衣橱")).toBeVisible();
  await button("穿搭").click();
  await expect(button("全部 0")).toBeVisible();
  await expect(button(name)).toHaveCount(0);
  await expect(heading(copyName)).toHaveCount(0);
  await expect(page.getByRole("img", { name: "穿搭效果图", exact: true })).toHaveCount(0);
  assert.equal((await context.request.get(sourceURL)).status(), 404);
  assert.equal((await context.request.get(photoURL)).status(), 404);
  assert.ok(owner, "outfit writes carry the expected-account condition");
  const wrongOwner = await context.request.post(copyURL, {
    headers: { Origin: origin, "X-Palette-Expected-Owner": owner },
    data: { revision: original.revision },
  });
  assert.equal(wrongOwner.status(), 401);
  assert.equal(copyPosts, 5);
  await checkCopy(lateId);
  await checkCopy(switchedId);
  assert.notEqual(lateId, switchedId);
  assert.equal((await api("/api/outfits")).counts.total, 5);
  console.log("320px 收藏筛选、并发版本、复制顺序与私图、双击、回执丢失及换号隔离通过");
} finally {
  droppedResponse.resolve();
  pendingResponse.resolve();
  accountSwitchResponse.resolve();
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
