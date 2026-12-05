import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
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

let { revision } = await api("/api/bootstrap", {});
async function fixtureItem(name, typeId) {
  const item = await api("/api/items", { revision, item: { name, typeId } });
  revision = item.revision;
  return item.id;
}
async function fixtureOutfit(name, itemIds = []) {
  const outfit = await api("/api/outfits", { revision, outfit: { name, itemIds } });
  revision = outfit.revision;
  return outfit.id;
}

const top = await fixtureItem("测试衬衫", "top_shirt");
const pants = await fixtureItem("测试长裤", "bottom_trousers");
await fixtureItem("测试短裤", "bottom_shorts");
const shoes = await fixtureItem("测试鞋", "shoes_sneakers");
await fixtureOutfit("较早的草稿");
for (let index = 1; index <= 20; index++) await fixtureOutfit(`分页草稿 ${index}`);
const clearedOutfit = await fixtureOutfit("已收藏的失效组合", [top, pants, shoes]);
({ revision } = await api(`/api/outfits/${clearedOutfit}/favorite`, { revision, favorite: true }));
({ revision } = await api(`/api/items/${pants}/clearance`, {
  revision,
  clearedOn: "2026-11-30",
  disposition: "donated",
}));

const server = await serveWeb(dist);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const failedRequests = [];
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
  const text = (value) => page.getByText(value, { exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const nameInput = page.locator('input[aria-label="穿搭名称"]');

  async function login(email) {
    await page.locator('input[aria-label="邮箱地址"]').fill(email);
    await page.locator('input[aria-label="密码"]').fill(password);
    await button("登录").click();
    await heading("我的衣橱").waitFor();
  }
  async function detail(name) {
    await button(name).click();
    await heading(name).waitFor();
  }

  await page.goto(origin);
  await login(first);
  await button("穿搭").click();
  await button("全部 22").waitFor();
  assert.equal(await button("较早的草稿").count(), 0);
  await button("加载更多穿搭").click();
  await button("较早的草稿").waitFor();
  await button("收藏 1").click();
  await button("已收藏的失效组合").waitFor();
  assert.equal(await button("较早的草稿").count(), 0);
  await detail("已收藏的失效组合");
  await text("包含已清理衣物").waitFor();
  await text("测试长裤 · 已清理").waitFor();
  await button("编辑穿搭").click();
  await button("下装").click();
  await button("添加 测试短裤").click();
  await text("下装最多选 1 件，请先移除一件").waitFor();
  assert.equal(await button("添加 测试长裤").count(), 0);
  await button("移除 测试长裤").click();
  await button("添加 测试短裤").click();
  await button("保存穿搭").click();
  await heading("已收藏的失效组合").waitFor();
  await text("有效").waitFor();
  await text("已收藏").waitFor();
  assert.equal(await text("测试长裤 · 已清理").count(), 0);

  await button("返回穿搭列表").click();
  await button("新建穿搭").click();
  await nameInput.fill("两用组合");
  await button("上装").click();
  await button("添加 测试衬衫").click();
  await page.getByText(/^还缺：/).waitFor();
  await button("返回").click();
  await button("继续编辑").click();
  assert.equal(await nameInput.inputValue(), "两用组合");
  await button("已选 测试衬衫").waitFor();

  const jpeg = await sharp({
    create: { width: 40, height: 20, channels: 3, background: "#567788" },
  })
    .jpeg()
    .toBuffer();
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
  await button("核对最新版本").click();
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
  await button("保存草稿").click();
  await button("核对最新版本").click();
  await text("另一处已修改这套穿搭。当前输入仍在，请返回详情查看最新版本").waitFor();
  assert.equal(await nameInput.inputValue(), "客户端另一版");
  assert.equal(await button("保存草稿").getAttribute("aria-disabled"), "true");
  await button("返回").click();
  await button("放弃修改并返回").click();
  await heading("其他端更新")
    .waitFor()
    .catch((cause) => {
      throw new Error(
        `Latest outfit did not load: ${JSON.stringify(failedRequests)}; page errors: ${JSON.stringify(errors)}`,
        { cause },
      );
    });

  await button("退出登录").click();
  await login(second);
  await button("穿搭").click();
  await text("此筛选暂无穿搭").waitFor();
  assert.equal(await privateImage.count(), 0);
  for (const path of [`outfits/${created.id}`, `assets/${created.imageId}/content`]) {
    assert.equal((await page.request.get(`${origin}${localApiPrefix}/api/${path}`)).status(), 404);
  }
  assert.deepEqual(errors, []);
  console.log("NSH 穿搭分页、收藏/失效、缺件、效果图、版本冲突与换号隔离通过");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
