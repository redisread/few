import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("公开演示无需密码、展示原稿数据和重置提示、账号锁定且可退出", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "进入演示", exact: true }).click();
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  await expect(page.getByLabel("演示说明")).toContainText("每天北京时间 04:00");
  await expect(page.getByRole("heading", { name: "白色纯棉T恤", exact: true })).toBeVisible();
  const stats = await (await page.request.get("/api/stats")).json();
  expect(stats.current.count).toBe(22);
  expect(stats.outfits).toMatchObject({ total: 6, favorite: 2, valid: 4, invalid: 1, draft: 1 });
  await page.getByRole("heading", { name: "白色纯棉T恤", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "衣物详情" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/account");
  await expect(page.getByRole("button", { name: "保存资料" })).toBeDisabled();
  await expect(page.getByLabel("显示名称")).toBeDisabled();
  await page.getByRole("button", { name: "退出登录", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "进入演示", exact: true })).toBeVisible();
  await expect.poll(async () => (await page.request.get("/api/me")).status()).toBe(401);
});
