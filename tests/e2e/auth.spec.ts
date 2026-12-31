import { expect, test } from "@playwright/test";

import setup from "./setup";

test.beforeEach(() => setup());

test("访客进入登录页，错误保留输入，重置失效可重新申请", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "欢迎回到 Few" })).toBeVisible();
  await page.getByLabel("邮箱地址").fill("not-registered@example.com");
  await page.getByLabel("密码", { exact: true }).fill("invalid-password-123");
  await page.getByRole("button", { name: "进入我的衣橱" }).click();
  await expect(page.getByRole("alert")).toContainText("邮箱或密码不正确");
  await expect(page.getByLabel("邮箱地址")).toHaveValue("not-registered@example.com");
  await page.screenshot({ path: `test-results/login-${info.project.name}.png`, fullPage: true });
  await page.getByRole("link", { name: "忘记密码？" }).click();
  await expect(page.getByRole("heading", { name: "找回你的密码" })).toBeVisible();
  await page.goto("/reset-password?error=INVALID_TOKEN");
  await expect(page.getByRole("alert")).toContainText("重置链接无效或已过期");
  await expect(page.getByRole("link", { name: "重新申请重置链接" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("注册页面和窄屏布局可操作", async ({ page }) => {
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: "开启你的私人衣橱" })).toBeVisible();
    await expect(page.getByLabel("邮箱地址")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});
