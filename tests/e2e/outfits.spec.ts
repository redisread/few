import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("穿搭草稿、选衣成套、收藏与复制走真实 API", async ({ page, request }) => {
  const origin = "http://localhost:5173";
  const email = `outfit-${crypto.randomUUID()}@example.com`;
  const password = "outfit-browser-password";
  const signup = await request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password, name: "穿搭测试" },
  });
  expect([200, 503]).toContain(signup.status());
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
      `UPDATE user SET email_verified=1 WHERE email='${email}'`,
    ],
    { stdio: "pipe" },
  );
  await page.goto("/login");
  await page.getByLabel("邮箱地址").fill(email);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "进入我的衣橱" }).click();
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  let revision = 0;
  for (const [name, typeId] of [
    ["白衬衫", "top_shirt"],
    ["黑长裤", "bottom_trousers"],
    ["灰长裤", "bottom_trousers"],
    ["运动鞋", "shoes_sneakers"],
  ]) {
    const response = await page.request.post("/api/items", {
      headers: { origin },
      data: { revision, item: { name, typeId } },
    });
    expect(response.status()).toBe(201);
    revision = (await response.json()).revision;
  }
  await page.getByRole("link", { name: "穿搭", exact: true }).click();
  await page.getByRole("link", { name: "创建第一套穿搭" }).click();
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByRole("heading", { name: "未命名穿搭", exact: true })).toBeVisible();
  await page.goto("/outfits/new");
  await page.getByLabel("穿搭名称").fill("通勤基础款");
  for (const [category, name] of [
    ["上装", "白衬衫"],
    ["下装", "黑长裤"],
    ["鞋履", "运动鞋"],
  ]) {
    await page.getByRole("button", { name: `选择${category}`, exact: true }).click();
    if (category === "上装")
      await page
        .getByRole("dialog")
        .getByRole("combobox", { name: "类型", exact: true })
        .selectOption("top_shirt");
    await page.getByLabel(name ?? "", { exact: true }).check();
    await page.getByRole("button", { name: "完成选择", exact: true }).click();
    if (category === "下装")
      await expect(page.getByText("还缺：鞋履", { exact: true })).toBeVisible();
  }
  await expect(page.getByText("当前状态：有效", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "选用灰长裤", exact: true }).click();
  await expect(page.getByRole("button", { name: "选用黑长裤", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByRole("button", { name: "选用灰长裤", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "保存穿搭", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "选用黑长裤", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "创建穿搭" }),
  ).toBeInViewport();
  await expect(page.getByRole("button", { name: "保存穿搭", exact: true })).toBeInViewport();
  await page.screenshot({
    path: `test-results/outfit-editor-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "保存穿搭", exact: true }).click();
  await expect(page.getByRole("heading", { name: "通勤基础款", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "收藏穿搭", exact: true }).click();
  await expect(page.getByRole("button", { name: "取消收藏", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "复制穿搭", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "通勤基础款（副本）", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "收藏穿搭", exact: true })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();
  await page.getByRole("button", { name: /^收藏 \d/ }).click();
  await expect(page.getByRole("heading", { name: "通勤基础款", exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "通勤基础款（副本）", exact: true }),
  ).not.toBeVisible();
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
