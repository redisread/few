import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localWebOrigin } from "../src/web-account.js";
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

const name = "历史照片衬衫";
const uploaded = [await upload(60, 25, "#345678"), await upload(42, 80, "#876543")];
const { revision } = await fixture("/api/bootstrap", {});
const top = await fixture("/api/items", {
  revision,
  item: { name, typeId: "top_shirt", notes: "初始备注", imageIds: uploaded },
});
const trousers = await fixture("/api/items", {
  revision: top.revision,
  item: { name: "历史搭配长裤", typeId: "bottom_trousers" },
});
const shoes = await fixture("/api/items", {
  revision: trousers.revision,
  item: { name: "历史搭配鞋", typeId: "shoes_sneakers" },
});
const outfit = await fixture("/api/outfits", {
  revision: shoes.revision,
  outfit: { name: "引用已清理衣物", itemIds: [top.id, trousers.id, shoes.id] },
});
const itemPath = `/api/items/${top.id}`;
const outfitPath = `/api/outfits/${outfit.id}`;
const historyPath = `/api/clearances?itemId=${top.id}`;
const clearedOn = "2026-04-16";
const saveNote = "历史详情读回\n保持两张照片";
const clear = (version, date = clearedOn) =>
  fixture(`${itemPath}/clearance`, {
    revision: version,
    clearedOn: date,
    disposition: "donated",
    reason: "合成清理记录",
  });
await clear(outfit.revision);
const baseline = (await fixture(historyPath)).entries[0];
const beforeOutfit = (await fixture(outfitPath)).outfit;
assert.equal(beforeOutfit.status, "invalid");

const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (label, tab = page) => tab.getByRole("button", { exact: true, name: label });
  const text = (value) => page.getByText(value, { exact: true });
  const field = (label, tab = page) =>
    tab.locator("input,textarea").and(tab.getByLabel(label, { exact: true }));
  async function login(email, tab = page) {
    await field("邮箱地址", tab).fill(email);
    await field("密码", tab).fill(password);
    await button("登录", tab).click();
    await expect(button("清理历史", tab)).toBeVisible();
  }
  async function openDetails() {
    await button(`查看 ${name}`).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(text(`${clearedOn} · 捐赠`)).toBeVisible();
  }
  async function edit() {
    await button("编辑衣物").click();
    await expect(field("备注")).toBeVisible();
  }
  await page.goto(localWebOrigin);
  await login(first);
  await button("清理历史").click();
  await openDetails();
  await edit();
  await field("备注").fill(saveNote);
  await button("将图片 2 设为主图").click();
  await button("保存衣物").click();
  await expect(button("返回清理历史")).toBeVisible();
  await expect(page.getByText("保持两张照片", { exact: false })).toBeVisible();
  const stackSize = await page.evaluate(() => history.length);
  await button("返回清理历史").click();
  await expect(page).toHaveURL(/#clearances(?:\?visit=[a-f0-9-]+)?$/);
  await button("返回衣橱").click();
  await expect(button("清理历史")).toBeVisible();
  assert.equal(await page.evaluate(() => history.length), stackSize);
  await page.goForward();
  await expect(page).toHaveURL(/#clearances(?:\?visit=[a-f0-9-]+)?$/);
  await openDetails();
  await expect(page.getByText("保持两张照片", { exact: false })).toBeVisible();

  await edit();
  await field("备注").fill("重载时丢弃的草稿");
  await expect(page).toHaveURL(/#edit-clearance=/);
  await page.reload();
  await expect(page).toHaveURL(/#clearance=/);
  await expect(page.getByText("保持两张照片", { exact: false })).toBeVisible();
  // Reloading the draft recovers the same single detail entry in browser history.
  await page.goBack();
  await expect(page).toHaveURL(/#clearances(?:\?visit=[a-f0-9-]+)?$/);
  await openDetails();
  const saved = (await fixture(itemPath)).item;
  assert.equal(saved.notes, saveNote);
  assert.deepEqual(saved.imageIds, [...uploaded].reverse());
  assert.equal(saved.cleared, true);
  assert.deepEqual((await fixture(historyPath)).entries, [{ ...baseline, imageId: uploaded[1] }]);
  assert.ok(!(await fixture("/api/items")).items.some(({ id }) => id === top.id));
  const savedOutfit = (await fixture(outfitPath)).outfit;
  assert.equal(savedOutfit.status, beforeOutfit.status);
  assert.deepEqual(savedOutfit.missingGroups, beforeOutfit.missingGroups);
  assert.deepEqual(
    savedOutfit.items.map(({ id, cleared }) => ({ id, cleared })),
    beforeOutfit.items.map(({ id, cleared }) => ({ id, cleared })),
  );

  await button("穿搭").click();
  await button("引用已清理衣物").click();
  await expect(text("包含已清理衣物")).toBeVisible();
  await expect(text(`${name} · 已清理`)).toBeVisible();
  await page.goto(`${localWebOrigin}/#clearance=${top.id}:${baseline.id}`);
  await expect(button("返回清理历史")).toBeVisible();

  await edit();
  await field("备注").fill("只存在草稿里的备注");
  const beforeUnrelated = (await fixture(itemPath)).item;
  await fixture("/api/scenes", { revision: beforeUnrelated.revision, name: "另一端新增场景" });
  await button("保存衣物").click();
  await button("刷新版本并保留输入").click();
  await expect(button("保存衣物")).toBeEnabled();
  await expect(field("备注")).toHaveValue("只存在草稿里的备注");
  await page.goBack();
  await button("继续编辑衣物").click();
  await expect(field("备注")).toHaveValue("只存在草稿里的备注");
  await button("返回衣物详情").click();
  await button("放弃修改并返回").click();
  await expect(button("返回清理历史")).toBeVisible();
  assert.equal((await fixture(itemPath)).item.notes, saveNote);

  await edit();
  await field("备注").fill("另一端恢复后不应保存");
  const beforeRestore = (await fixture(itemPath)).item;
  await fixture(`${itemPath}/clearance/restore`, { revision: beforeRestore.revision });
  await button("保存衣物").click();
  await button("刷新版本并保留输入").click();
  await expect(page.getByRole("alert")).toContainText("该衣物已恢复为在用");
  await expect(button("保存衣物")).toHaveCount(0);
  await button("返回衣物详情").click();
  await button("放弃修改并返回").click();
  await expect(text("该衣物已恢复为在用。")).toBeVisible();
  assert.equal((await fixture(itemPath)).item.notes, saveNote);

  const active = (await fixture(itemPath)).item;
  await clear(active.revision);
  await button("返回清理历史").click();
  await openDetails();
  await edit();
  await field("备注").fill("旧清理记录不应保存");
  const beforeRepeated = (await fixture(itemPath)).item;
  const restored = await fixture(`${itemPath}/clearance/restore`, {
    revision: beforeRepeated.revision,
  });
  await clear(restored.revision, "2026-04-17");
  await button("保存衣物").click();
  await button("刷新版本并保留输入").click();
  await expect(page.getByRole("alert")).toContainText("清理记录已变化");
  await expect(button("保存衣物")).toHaveCount(0);
  await button("返回衣物详情").click();
  await button("放弃修改并返回").click();
  await expect(text("清理记录已变化，请从清理历史重新选择。")).toBeVisible();
  await button("返回清理历史").click();
  await button(`查看 ${name}`).click();
  await expect(text("2026-04-17 · 捐赠")).toBeVisible();

  await edit();
  await field("备注").fill("回收站衣物不可被旧草稿覆盖");
  const beforeTrash = (await fixture(itemPath)).item;
  await fixture(`${itemPath}/delete`, { revision: beforeTrash.revision, cascade: true });
  await button("保存衣物").click();
  await expect(page.getByRole("alert")).toContainText("该衣物已不在清理历史中");
  await button("返回衣物详情").click();
  await button("放弃修改并返回").click();
  await expect(text("衣物已不在清理历史中，可能已移入回收站。")).toBeVisible();
  await expect(button("编辑衣物")).toHaveCount(0);
  await button("返回清理历史").click();
  await expect(button(`查看 ${name}`)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(button("清理历史")).toBeVisible();

  const pantsPath = `/api/items/${trousers.id}`;
  const ownedPants = (await fixture(pantsPath)).item;
  await fixture(`${pantsPath}/clearance`, {
    revision: ownedPants.revision,
    clearedOn,
    disposition: "donated",
    reason: "仅第一个账号可见",
  });
  const privateEntry = (await fixture(`/api/clearances?itemId=${trousers.id}`)).entries[0];
  await page.goto(`${localWebOrigin}/#clearance=${trousers.id}:${privateEntry.id}`);
  await expect(text("仅第一个账号可见")).toBeVisible();
  await edit();
  await field("备注").fill("换号前的旧历史草稿");
  // Restart the authentication window after the rapid, synthetic history navigation above.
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
      "--command",
      "DELETE FROM rate_limit",
    ],
    { cwd: fileURLToPath(new URL("../../../", import.meta.url)), stdio: "pipe" },
  );
  const other = await context.newPage();
  await other.goto(`${localWebOrigin}/#account`);
  await button("退出登录", other).click();
  await login(second, other);
  await expect(field("备注", page)).toHaveCount(0);
  await expect(page.getByText("仅第一个账号可见", { exact: true })).toHaveCount(0);
  await other.goto(`${localWebOrigin}/#clearance=${trousers.id}:${privateEntry.id}`);
  await expect(other.getByText("衣物已不在清理历史中，可能已移入回收站。")).toBeVisible();
  await expect(button("编辑衣物", other)).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log("320px 清理历史编辑、读回与取消、照片与穿搭、并发状态、换号与深链接隔离通过");
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
