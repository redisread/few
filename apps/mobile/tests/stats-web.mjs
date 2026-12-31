import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, origin as backend, password } from "./local-accounts.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");
const first = await account();
const second = await account();
const signIn = await fetch(`${backend}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { Origin: backend, "Content-Type": "application/json" },
  body: JSON.stringify({ email: first, password }),
});
assert.ok(signIn.ok, `local signin ${signIn.status}`);
const cookie = signIn.headers
  .getSetCookie()
  .find((value) => value.startsWith("better-auth.session_token="))
  ?.split(";")[0];
assert.ok(cookie);
await signIn.body?.cancel();

async function putFixture(path, input) {
  const response = await fetch(backend + path, {
    method: "POST",
    headers: { Origin: backend, Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.ok(response.ok, `${path}: ${response.status}`);
  return response.json();
}

let { revision } = await putFixture("/api/bootstrap", {});
const longSceneName = "W".repeat(40);
const scene = await putFixture("/api/scenes", { revision, name: longSceneName });
({ revision } = await putFixture("/api/items", {
  revision: scene.revision,
  item: {
    name: "零元衬衫",
    typeId: "top_shirt",
    priceFen: 0,
    seasons: ["spring", "summer"],
    sceneIds: [scene.id],
  },
}));
({ revision } = await putFixture("/api/items", {
  revision,
  item: { name: "未定价衬衫", typeId: "top_shirt" },
}));
const cleared = await putFixture("/api/items", {
  revision,
  item: { name: "统计清理长裤", typeId: "bottom_trousers" },
});
const outfit = await putFixture("/api/outfits", {
  revision: cleared.revision,
  outfit: { name: "统计搭配", itemIds: [cleared.id] },
});
const starred = await putFixture(`/api/outfits/${outfit.id}/favorite`, {
  revision: outfit.revision,
  favorite: true,
});
await putFixture(`/api/items/${cleared.id}/clearance`, {
  revision: starred.revision,
  clearedOn: "2026-11-15",
  disposition: "donated",
  reason: "",
});

const browser = await chromium.launch();
let server;
try {
  server = await serveWeb(process.argv[2]);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const typeControl = () => page.getByRole("combobox", { name: "衣物类型", exact: true });
  const typeOption = (name) => page.getByRole("option", { name, exact: true });
  const text = (value) => page.getByText(value, { exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const field = (label) => page.locator("input").and(page.getByLabel(label, { exact: true }));
  const dateButtonLabel = (value) => value;
  const dateFieldButton = (label) =>
    page.getByRole("combobox", { name: new RegExp(`^${label}(，.*)?$`) });
  async function selectDate(label, value) {
    await dateFieldButton(label).click();
    const target = page.getByRole("button", { name: dateButtonLabel(value), exact: true });
    for (let month = 0; month < 12 && !(await target.isVisible().catch(() => false)); month += 1) {
      await page.getByRole("button", { name: "上个月", exact: true }).click();
    }
    await expect(target).toBeVisible();
    await target.click();
  }
  const statsRequests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === `${localApiPrefix}/api/stats`) statsRequests.push(url.search);
  });

  async function login(email) {
    await field("邮箱地址").fill(email);
    await field("密码").fill(password);
    await button("登录").click();
  }

  await page.goto(localWebOrigin);
  await login(first);
  await expect(heading("我的衣橱")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "主要导航" });
  await expect(nav.getByRole("button")).toHaveCount(4);
  await expect(button("衣橱")).toHaveAttribute("aria-pressed", "true");
  const mobileNav = await button("统计").boundingBox();
  assert.ok(mobileNav?.y > 744, "phone navigation stays near the bottom");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect.poll(async () => (await button("统计").boundingBox())?.y).toBeLessThan(145);
  await page.setViewportSize({ width: 320, height: 700 });
  await button("穿搭").click();
  await expect(heading("穿搭")).toBeVisible();
  await button("统计").focus();
  await page.keyboard.press("Enter");
  await expect(heading("衣橱统计")).toBeVisible();
  await expect(button("统计")).toHaveAttribute("aria-pressed", "true");
  await expect(button("统计")).toBeFocused();
  await expect(page).toHaveURL(/#stats$/);
  await expect(text("已录入价格总额 ¥0.00")).toBeVisible();
  await expect(text("价格填写覆盖率 50%")).toBeVisible();
  await expect(text("范围内已清理 1 件")).toBeVisible();
  await expect(text("失效 1 套")).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const longScene = page.locator(`[aria-label="${longSceneName}"]`);
  await expect(longScene).toBeVisible();
  assert.ok(
    await longScene.evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      const rects = Array.from(range.getClientRects());
      return rects.length > 0 && rects.every((rect) => rect.right <= innerWidth);
    }),
    "a valid unbroken scene name wraps within the phone viewport",
  );

  const largestChartControl = await button("类型数量 Top 8表格").boundingBox();
  assert.ok(largestChartControl && largestChartControl.x + largestChartControl.width <= 320);
  await button("季节分布表格").click();
  await expect(button("季节分布表格")).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("table", { name: "季节分布" }).getByRole("cell", { name: "春", exact: true }),
  ).toBeVisible();

  await button("清理类型表格").click();
  await expect(page.getByRole("table", { name: "清理类型" })).toBeVisible();
  await button("自定义清理日期").click();
  await selectDate("清理开始日期", "2026-11-20");
  await selectDate("清理结束日期", "2026-11-10");
  const beforeInvalid = statsRequests.length;
  await button("筛选清理日期").click();
  await expect(page.getByRole("alert")).toContainText("开始日期不能晚于结束日期");
  assert.equal(statsRequests.length, beforeInvalid);

  await selectDate("清理结束日期", "2026-11-30");
  await button("筛选清理日期").click();
  await expect(page).toHaveURL(/#stats\?from=2026-11-20&to=2026-11-30$/);
  await expect(text("范围内已清理 0 件")).toBeVisible();
  await expect(text("已录入价格总额 ¥0.00")).toBeVisible();
  await page.goBack();
  await expect(text("范围内已清理 1 件")).toBeVisible();
  await expect(page.getByRole("table", { name: "清理类型" })).toBeVisible();
  await page.goForward();
  await expect(text("范围内已清理 0 件")).toBeVisible();
  await page.reload();
  await expect(dateFieldButton("清理开始日期")).toContainText("2026年11月20日");
  await expect(text("范围内已清理 0 件")).toBeVisible();
  await page.getByRole("button", { name: "清除清理开始日期", exact: true }).click();
  await expect(dateFieldButton("清理开始日期")).toContainText("选择日期");
  await selectDate("清理开始日期", "2026-11-20");

  let rangeHeld = false;
  const release = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const delayedRange = async (route) => {
    const response = await route.fetch();
    rangeHeld = true;
    try {
      await release.promise;
      await route.fulfill({ response });
    } catch {
      // Switching ranges can abort the held request before it reaches the page.
    } finally {
      finished.resolve();
    }
  };
  await page.route("**/api/stats?from=2026-11-22*", delayedRange);
  await selectDate("清理开始日期", "2026-11-22");
  try {
    await button("筛选清理日期").click();
    await expect.poll(() => rangeHeld).toBe(true);
    await button("全部").click();
    await expect(text("范围内已清理 1 件")).toBeVisible();
  } finally {
    release.resolve();
  }
  await finished.promise;
  await page.unroute("**/api/stats?from=2026-11-22*", delayedRange);
  await expect(text("范围内已清理 1 件")).toBeVisible();

  await page.route("**/api/stats?from=*", (route) =>
    route.fulfill({ status: 503, json: { message: "本地模拟统计失败" } }),
  );
  await button("近30天").click();
  await expect(page.getByRole("alert")).toHaveText("本地模拟统计失败");
  await expect(text("范围内已清理 0 件")).toHaveCount(0);
  await page.unroute("**/api/stats?from=*");
  await button("重试统计").click();
  await expect(page.getByText(/^范围内已清理 /)).toBeVisible();

  await page.goto(`${localWebOrigin}/#stats?from=2026-02-30`);
  await expect(page.getByRole("alert")).toContainText("请检查清理起止日期");
  await button("全部").click();
  await expect(page).toHaveURL(/#stats$/);
  await expect(text("范围内已清理 1 件")).toBeVisible();

  await button("我的").click();
  await expect(heading("我的")).toBeVisible();
  await button("回收站").click();
  await expect(
    page.locator('[role="navigation"] [role="button"][aria-label="我的"]'),
  ).toHaveAttribute("aria-pressed", "true");
  for (const viewport of [
    { width: 320, height: 700 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(async () => {
        const back = await button("返回我的").boundingBox();
        const tab = await page
          .locator('[role="navigation"] [role="button"][aria-label="我的"]')
          .boundingBox();
        return (
          back &&
          tab &&
          (viewport.width > 768 ? tab.y + tab.height <= back.y : back.y + back.height <= tab.y)
        );
      })
      .toBe(true);
  }
  await expect(button("退出登录")).toHaveCount(0);
  await button("返回我的").click();
  await button("退出登录").click();
  await login(second);
  await button("统计").click();
  await expect(text("暂无在用衣物。")).toBeVisible();
  await expect(page.getByText("0 件 · 0%", { exact: true })).toHaveCount(0);
  await expect(text("已录入价格总额 ¥0.00")).toHaveCount(0);
  await expect(text("范围内已清理 0 件")).toBeVisible();
  await button("去添加衣物").click();
  await button("返回统计").click();
  await expect(heading("衣橱统计")).toBeVisible();
  await page.goBack();
  await expect(heading("我的衣橱")).toBeVisible();
  await page.goForward();
  await expect(heading("衣橱统计")).toBeVisible();
  await button("去添加衣物").click();
  await expect(heading("录入衣物")).toBeVisible();
  await field("衣物名称").fill("退出前保留的草稿");
  await page.goBack();
  await button("继续编辑").click();
  await expect(field("衣物名称")).toHaveValue("退出前保留的草稿");
  await page.evaluate(() => {
    window.location.hash = "stats";
  });
  await button("放弃并返回").click();
  await expect(heading("衣橱统计")).toBeVisible();
  await button("穿搭").click();
  await button("统计").click();
  await button("自定义清理日期").click();
  await selectDate("清理开始日期", "2026-11-20");
  await button("筛选清理日期").click();
  await button("去添加衣物").click();
  await field("衣物名称").fill("连续后退时仍保留的草稿");
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/#outfit$/);
  await button("继续编辑").click();
  await expect(field("衣物名称")).toHaveValue("连续后退时仍保留的草稿");
  await button("返回统计").click();
  await button("放弃并返回").click();
  await expect(heading("衣橱统计")).toBeVisible();
  await expect(page).toHaveURL(/#stats\?from=2026-11-20$/);
  await expect(dateFieldButton("清理开始日期")).toContainText("2026年11月20日");
  await page.goBack();
  await expect(heading("穿搭")).toBeVisible();
  await button("衣橱").click();
  await button("统计").click();
  await button("去添加衣物").click();
  await field("衣物名称").fill("放弃后不影响普通录入的草稿");
  await page.goBack();
  await page.goBack();
  await button("放弃并返回").click();
  await expect(heading("我的衣橱")).toBeVisible();
  await button("录入衣物").click();
  await expect(button("返回衣橱")).toBeVisible();
  await button("返回衣橱").click();
  await expect(heading("我的衣橱")).toBeVisible();
  await button("穿搭").click();
  await button("衣橱").click();
  await button("统计").click();
  const unexpectedListRequests = [];
  await page.route(`**${localApiPrefix}/api/items?*`, async (route) => {
    unexpectedListRequests.push(route.request().url());
    await route.abort();
  });
  await button("去添加衣物").click();
  await expect(button("返回统计")).toBeEnabled();
  assert.deepEqual(unexpectedListRequests, []);
  await page.unroute(`**${localApiPrefix}/api/items?*`);
  await field("衣物名称").fill("从历史菜单直接跳回衣橱");
  await page.evaluate(() => window.history.go(-2));
  await expect(page).toHaveURL(/#$/);
  await button("继续编辑").click();
  await expect(field("衣物名称")).toHaveValue("从历史菜单直接跳回衣橱");
  await button("返回统计").click();
  await button("放弃并返回").click();
  await expect(heading("衣橱统计")).toBeVisible();

  await button("自定义清理日期").click();
  await selectDate("清理开始日期", "2026-11-20");
  await button("筛选清理日期").click();
  await button("去添加衣物").click();
  await field("衣物名称").fill("保留原始统计日期");
  await page.evaluate(() => {
    window.location.hash = "stats?from=2026-11-20&from=2026-11-23";
  });
  await button("继续编辑").click();
  await button("返回统计").click();
  await button("放弃并返回").click();
  await expect(page).toHaveURL(/#stats\?from=2026-11-20$/);
  await expect(dateFieldButton("清理开始日期")).toContainText("2026年11月20日");
  await button("去添加衣物").click();
  await field("衣物名称").fill("保存响应丢失后读回的衬衫");
  await typeControl().click();
  await typeOption("衬衫").click();
  const lostResult = async (route) => {
    assert.equal(route.request().method(), "POST");
    const reply = await route.fetch();
    assert.ok(reply.ok(), "the Worker saved the item before the reply was lost");
    await route.fulfill({ status: 503, json: { message: "本地模拟保存响应丢失" } });
  };
  await page.route(`**${localApiPrefix}/api/items`, lostResult);
  await button("保存衣物").click();
  await expect(text("请确认衣橱里是否已有该衣物，再决定是否重新录入。")).toBeVisible();
  await page.unroute(`**${localApiPrefix}/api/items`, lostResult);
  await button("返回衣橱").click();
  await button("放弃并返回").click();
  await expect(button("保存响应丢失后读回的衬衫")).toBeVisible();
  assert.deepEqual(pageErrors, []);
  console.log("NSH 统计、日期历史、四入口、换号和草稿保护通过");
} finally {
  await browser.close();
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
}
