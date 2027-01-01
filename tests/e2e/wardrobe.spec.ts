import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

import setup from "./setup";

test.beforeEach(() => setup());

test("真实数据库：登录、添加衣物、刷新详情、搜索与窄屏布局", async ({ page, request }) => {
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const password = "browser-wardrobe-password";
  // 本地测试夹具直接验证邮箱；真实邮件投递另在生产验收，不伪装为投递测试。
  const signup = await request.post("/api/auth/sign-up/email", {
    headers: { origin: "http://localhost:5173" },
    data: { name: "浏览器测试", email, password },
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
  await page.getByRole("link", { name: "添加第一件衣物" }).click();
  await page.getByLabel("衣物名称").fill("白色亚麻衬衫 100%");
  const itemDialog = page.getByRole("dialog", { name: "添加衣物" });
  await itemDialog.getByRole("button", { name: "上装", exact: true }).click();
  await itemDialog.getByRole("button", { name: "衬衫", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("not-an-image"),
  });
  await expect(page.getByRole("alert")).toContainText("无法读取");
  await expect(page.getByLabel("衣物名称")).toHaveValue("白色亚麻衬衫 100%");
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/image.png");
  await expect(page.getByRole("img", { name: "衣物图片 1" })).toBeVisible();
  await page.getByText("补充可选信息").click();
  await page.getByLabel("新场景名称").fill("旅行");
  await page.getByRole("button", { name: "新增场景", exact: true }).click();
  await page.getByLabel("旅行", { exact: true }).check();
  await page.getByLabel("春", { exact: true }).check();
  await page.getByLabel("周末", { exact: true }).check();
  await page.getByLabel("购买价格（元）").fill("0");
  await page.getByLabel("品牌", { exact: true }).fill("日常");
  await page.getByRole("button", { name: "保存衣物" }).click();
  await expect(page.getByRole("heading", { name: "白色亚麻衬衫 100%" })).toBeVisible();
  await expect(page.getByText("衣物已加入，试着搭配一下", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "创建一套穿搭", exact: true })).toHaveAttribute(
    "href",
    "/outfits/new",
  );
  await expect(
    page.getByRole("link", { name: "查看这件衣物的清理记录", exact: true }),
  ).toHaveAttribute("href", /\/clearances\?scope=all&itemId=/);
  await page.reload();
  const photo = page.getByRole("img", { name: "白色亚麻衬衫 100%", exact: true });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(2);
  await expect(
    page.getByRole("dialog", { name: "衣物详情" }).getByText("¥0.00", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("dd").filter({ hasText: "周末" })).toContainText("旅行");
  const originalUrl = page.url();
  const originalImage = await photo.getAttribute("src");
  await page.getByRole("button", { name: "复制衣物", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "白色亚麻衬衫 100%（副本）", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "编辑衣物", exact: true }).click();
  await expect(page.getByLabel("衣物名称")).toHaveValue("白色亚麻衬衫 100%（副本）");
  await page.getByLabel("衣物名称").fill("修改后的副本");
  await page.getByRole("button", { name: "调整图片 1", exact: true }).click();
  await expect(page.getByRole("img", { name: "裁剪预览" })).toBeVisible();
  await page.getByRole("button", { name: "旋转90°", exact: true }).click();
  await page.getByRole("slider", { name: "放大", exact: true }).fill("2");
  await page.getByRole("button", { name: "应用调整", exact: true }).click();
  await expect(page.getByRole("img", { name: "裁剪预览" })).not.toBeVisible();
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  await expect(page.getByRole("heading", { name: "修改后的副本", exact: true })).toBeVisible();
  const edited = page.getByRole("img", { name: "修改后的副本", exact: true });
  await expect
    .poll(() => edited.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(1);
  expect(await edited.getAttribute("src")).not.toBe(originalImage);
  await expect(
    page.getByRole("dialog", { name: "衣物详情" }).getByText("¥0.00", { exact: true }),
  ).toBeVisible();
  await page.goto(originalUrl);
  await expect(photo).toHaveAttribute("src", originalImage ?? "");
  await expect
    .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(2);
  await page
    .getByRole("dialog", { name: "衣物详情" })
    .getByRole("button", { name: "关闭", exact: true })
    .click();
  await page.getByLabel("搜索衣物").fill("100%");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.getByRole("heading", { name: "白色亚麻衬衫 100%" })).toBeVisible();
  await page.screenshot({
    path: `test-results/wardrobe-${test.info().project.name}.png`,
    fullPage: true,
  });
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
  await page.getByRole("link", { name: "我的", exact: true }).click();
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.getByRole("heading", { name: "欢迎回到 Few" })).toBeVisible();
});
