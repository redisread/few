import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, origin as backend, password } from "./local-accounts.mjs";

const dist = process.argv[2];
assert.ok(dist, "pass the unpacked NSH Web bundle");
const first = await account();
const second = await account();
const signIn = await fetch(`${backend}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { Origin: backend, "Content-Type": "application/json" },
  body: JSON.stringify({ email: first, password }),
});
assert.equal(signIn.status, 200);
const cookie = signIn.headers
  .getSetCookie()
  .find((value) => value.startsWith("better-auth.session_token="))
  ?.split(";")[0];
assert.ok(cookie);
await signIn.body?.cancel();

function request(path, body) {
  return fetch(backend + path, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers: { Origin: backend, "Content-Type": "application/json", Cookie: cookie },
  });
}
async function api(path, body) {
  const response = await request(path, body);
  assert.ok(response.ok, `${path}: ${response.status}`);
  return response.json();
}
let { revision } = await api("/api/bootstrap", {});
async function item(name, typeId) {
  const result = await api("/api/items", { revision, item: { name, typeId } });
  revision = result.revision;
  return result.id;
}
const top = await item("回收测试衬衫", "top_shirt");
const trousers = await item("跨批依赖长裤", "bottom_trousers");
const { id: outfit, revision: start } = await api("/api/outfits", {
  revision,
  outfit: { name: "测试通勤组合", itemIds: [top, trousers] },
});
({ revision } = await api(`/api/items/${trousers}/clearance`, {
  revision: start,
  clearedOn: "2026-12-05",
  disposition: "other",
  reason: "",
}));
assert.equal((await api(`/api/outfits/${outfit}`)).outfit.status, "invalid");

const browser = await chromium.launch();
let server;
let page;
const pageErrors = [];
try {
  server = await serveWeb(dist);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const text = (value) => page.getByText(value, { exact: true });
  async function login(email, tab = page) {
    await tab.locator("input[aria-label=邮箱地址]").fill(email);
    await tab.locator("input[aria-label=密码]").fill(password);
    await tab.getByRole("button", { name: "登录", exact: true }).click();
    await tab.getByRole("button", { name: "清理历史", exact: true }).waitFor();
  }
  await page.goto(localWebOrigin);
  await login(first);
  const otherTab = await context.newPage();
  otherTab.setDefaultTimeout(12_000);
  await otherTab.goto(localWebOrigin);
  await otherTab.getByRole("button", { name: "我的", exact: true }).click();
  const secondTabLogout = otherTab.getByRole("button", { name: "退出登录", exact: true });
  await secondTabLogout.waitFor();
  await button("回收测试衬衫").click();
  await button("清理衣物").click();
  await text("关联 1 套穿搭，清理后新增失效 0 套。").waitFor();
  await text("测试通勤组合").waitFor();
  await button("捐赠").click();
  const reason = page.locator("input").and(page.getByLabel("清理原因（选填）", { exact: true }));
  await reason.fill("尺码不合");
  await api(`/api/items/${trousers}/clearance/restore`, { revision });
  const conflict = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/items/${top}/clearance`) && response.status() === 409,
  );
  await button("确认清理").click();
  await conflict;
  await button("重新读取并确认影响").waitFor();
  assert.equal(await button("确认清理").count(), 0);
  await button("重新读取并确认影响").click();
  await text("关联 1 套穿搭，清理后新增失效 1 套。").waitFor();
  await reason.waitFor();
  assert.equal(await reason.inputValue(), "尺码不合");
  assert.equal(await button("捐赠").getAttribute("aria-pressed"), "true");
  await button("确认清理").click();
  await button("清理历史").click();
  await text("尺码不合").waitFor();
  assert.equal((await api(`/api/outfits/${outfit}`)).outfit.status, "invalid");
  await button("恢复 回收测试衬衫").click();
  await text("以下 1 套穿搭会重新判断状态").waitFor();
  const restoreEndpoint = `**${localApiPrefix}/api/items/${top}/clearance/restore`;
  const restoreStarted = Promise.withResolvers();
  const releaseRestore = Promise.withResolvers();
  const restoreDispatched = Promise.withResolvers();
  const holdRestore = async (route) => {
    restoreStarted.resolve();
    await releaseRestore.promise;
    await route.continue().then(restoreDispatched.resolve, restoreDispatched.reject);
  };
  await page.route(restoreEndpoint, holdRestore);
  try {
    await button("恢复为在用").click();
    await restoreStarted.promise;
    await page.goBack();
    await text("以下 1 套穿搭会重新判断状态").waitFor();
    await page.waitForURL(/#clearances(?:\?visit=[a-f0-9-]+)?$/);
  } finally {
    releaseRestore.resolve();
    await restoreDispatched.promise;
    await page.unroute(restoreEndpoint, holdRestore);
  }
  await text("暂无已清理衣物").waitFor();
  await button("全部记录").click();
  await text("已恢复为在用").nth(1).waitFor();
  await button("返回衣橱").click();
  await button("回收测试衬衫").click();
  await button("清理衣物").click();
  await button("确认清理").click();
  await button("清理历史").click();
  await button("移入回收站 回收测试衬衫").click();
  await text("以下 1 套穿搭也会移入回收站").waitFor();
  await button("删除衣物及关联穿搭").click();
  await text("暂无已清理衣物").waitFor();
  await button("返回衣橱").click();
  let impact = await api(`/api/items/${trousers}/impact`);
  await api(`/api/items/${trousers}/delete`, { revision: impact.revision, cascade: false });
  await button("我的").click();
  await button("回收站").click();
  await button("恢复本次删除").click();
  await text("请先恢复：跨批依赖长裤").waitFor();
  await page.keyboard.press("Escape");
  await button("恢复本次删除").waitFor();
  await button("恢复本次删除").click();
  await button("确认恢复").waitFor();
  ({ revision } = await api("/api/bootstrap", {}));
  await item("恢复前的并发变更", "top_shirt");
  const restoreConflict = page.waitForResponse(
    (response) =>
      response.url().includes("/api/trash/batch/") &&
      response.url().endsWith("/restore") &&
      response.status() === 409,
  );
  await button("确认恢复").click();
  await restoreConflict;
  await button("重新读取恢复计划").click();
  await button("确认恢复").click();
  await text("部分恢复完成").waitFor();
  await button("完成").click();
  assert.equal((await request(`/api/outfits/${outfit}`)).status, 404);
  impact = await api(`/api/items/${top}/impact`);
  assert.equal(impact.clearance, null);
  assert.ok(
    (await api("/api/clearances?scope=all")).entries.some(
      (entry) => entry.itemId === top && entry.restoreSource === "trash_restore",
    ),
  );
  await button("单项恢复 跨批依赖长裤").click();
  await button("确认恢复").click();
  await text("恢复完成").waitFor();
  await button("完成").click();
  await button("恢复本次删除").click();
  const restoreRequest = page.waitForRequest(
    (r) => r.url().includes("/api/trash/") && r.url().endsWith("/restore"),
  );
  await button("确认恢复").click();
  const { url, headers, body } = await restoreRequest.then((r) => ({
    url: new URL(r.url()).pathname,
    headers: r.headers(),
    body: r.postData(),
  }));
  assert.ok(headers["x-palette-expected-owner"]);
  await text("恢复完成").waitFor();
  await button("完成").click();
  await text("回收站为空").waitFor();
  assert.equal((await request(`/api/outfits/${outfit}`)).status, 200);
  ({ revision } = await api("/api/bootstrap", {}));
  const repeated = await item("重新删除的衣物", "top_shirt");
  ({ revision } = await api(`/api/items/${repeated}/delete`, { revision, cascade: false }));
  await button("返回我的").click();
  await button("回收站").click();
  const restoreRepeated = button("单项恢复 重新删除的衣物");
  await restoreRepeated.waitFor();
  ({ revision } = await api(`/api/trash/item/${repeated}/restore`, { revision }));
  await api(`/api/items/${repeated}/delete`, { revision, cascade: false });
  await restoreRepeated.click();
  await text("回收站已发生变化，请重新选择要恢复的记录。").waitFor();
  assert.equal(await button("确认恢复").count(), 0);
  await button("返回回收站并刷新").click();
  await restoreRepeated.click();
  await button("确认恢复").click();
  await text("恢复完成").waitFor();
  await button("完成").click();
  await text("回收站为空").waitFor();
  ({ revision } = await api("/api/bootstrap", {}));
  const pendingItem = await item("换号前的待恢复衣物", "top_shirt");
  await api(`/api/items/${pendingItem}/delete`, { revision, cascade: false });
  await button("返回我的").click();
  await button("回收站").click();
  const captured = Promise.withResolvers();
  const release = Promise.withResolvers();
  const delivered = Promise.withResolvers();
  await page.route("**/api/trash/item/*/preview", async (route) => {
    try {
      const reply = await route.fetch();
      captured.resolve(reply.status());
      await release.promise;
      await route.fulfill({ response: reply });
    } catch (error) {
      captured.reject(error);
    } finally {
      delivered.resolve();
    }
  });
  try {
    await Promise.all([
      page.waitForRequest("**/api/trash/item/*/preview"),
      button("单项恢复 换号前的待恢复衣物").click(),
    ]);
    await text("确认恢复内容").waitFor();
    assert.equal(await captured.promise, 200);
    await secondTabLogout.click();
    await button("登录").waitFor();
    await text("确认恢复内容").waitFor({ state: "hidden" });
    await login(second, otherTab);
    await button("清理历史").waitFor();
  } finally {
    release.resolve();
  }
  await delivered.promise;
  assert.equal(await text("确认恢复内容").isVisible(), false);
  assert.equal(await text("换号前的待恢复衣物").isVisible(), false);
  await button("我的").click();
  await button("回收站").click();
  await text("回收站为空").waitFor();
  assert.equal(await text("测试通勤组合").count(), 0);
  const stale = await page.evaluate(
    async ({ url, owner, body, prefix }) => {
      const list = `${prefix}/api/trash/batches`;
      const before = await fetch(list).then((response) => response.json());
      const staleRead = await fetch(list, { headers: { "x-palette-expected-owner": owner } });
      const staleWrite = await fetch(url, {
        method: "POST",
        body,
        headers: { "x-palette-expected-owner": owner, "Content-Type": "application/json" },
      });
      const after = await fetch(list).then((response) => response.json());
      return { read: staleRead.status, write: staleWrite.status, before, after };
    },
    { url, owner: headers["x-palette-expected-owner"], body, prefix: localApiPrefix },
  );
  assert.equal(stale.read, 401);
  assert.equal(stale.write, 401);
  assert.deepEqual(stale.before, stale.after);
  assert.deepEqual(pageErrors, []);
  console.log("NSH 清理、软删除、部分恢复、重新确认版本及账号隔离通过");
} catch (cause) {
  throw new Error(
    `Lifecycle flow failed; page errors: ${JSON.stringify(pageErrors)}; body: ${await page?.getByRole("alert").allTextContents()}`,
    { cause },
  );
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
