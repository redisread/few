import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("账户资料保存与回收站入口", async ({ page, request }) => {
  const origin = "http://localhost:5173";
  const email = `account-${crypto.randomUUID()}@example.com`;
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
  await expect(page.getByRole("link", { name: "我的", exact: true })).toBeVisible({
    timeout: 1000,
  });
  const accountEntry = page.getByRole("link", { name: "我的", exact: true });
  await expect(page.getByRole("navigation", { name: "主要导航" }).getByRole("link")).toHaveCount(4);
  await accountEntry.click();
  await expect(accountEntry).toHaveAttribute("aria-current", "page");
  for (const label of ["在用衣物", "穿搭", "已清理（可恢复）", "回收站"]) {
    await expect(
      page.getByRole("region", { name: "数据一览" }).getByText(label, { exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "恢复示例数据" })).toHaveCount(0);
  await page.getByLabel("显示名称").fill("我的胶囊衣橱");
  await page.route(
    "**/api/auth/update-user",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "暂时无法保存" }),
      }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "保存名称", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("暂时无法保存");
  await expect(page.getByLabel("显示名称")).toHaveValue("我的胶囊衣橱");
  await page.getByRole("button", { name: "保存名称", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("资料已保存");
  await expect(page.getByLabel("显示名称")).toHaveValue("我的胶囊衣橱");
  await page.reload();
  await expect(page.getByLabel("显示名称")).toHaveValue("我的胶囊衣橱");
  await page.screenshot({
    path: `test-results/account-${test.info().project.name}.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 320, height: 812 });
  await expect(page.getByLabel("显示名称")).toHaveCSS("font-size", "16px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page
    .getByRole("navigation", { name: "主要导航" })
    .getByRole("link", { name: "衣橱", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  await accountEntry.click();
  await page.getByRole("link", { name: "打开回收站", exact: true }).click();
  await expect(page.getByRole("heading", { name: "回收站", exact: true })).toBeVisible();
  await expect(accountEntry).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "返回我的", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.setViewportSize({ width: 320, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
