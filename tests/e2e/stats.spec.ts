import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("统计口径与空衣橱回顾", async ({ page, request }) => {
  const origin = "http://localhost:5173";
  const email = `stats-${crypto.randomUUID()}@example.com`;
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
  const a = await (
    await page.request.post("/api/items", {
      headers: { origin },
      data: {
        revision: 0,
        item: { name: "衬衫", typeId: "top_shirt", priceFen: 12000, seasons: ["spring", "summer"] },
      },
    })
  ).json();
  const b = await (
    await page.request.post("/api/items", {
      headers: { origin },
      data: { revision: 1, item: { name: "长裤", typeId: "bottom_trousers" } },
    })
  ).json();
  await page.goto("/stats");
  await expect(page.getByRole("heading", { name: "衣橱统计", exact: true })).toBeVisible({
    timeout: 1000,
  });
  await expect(page.getByText("¥120.00", { exact: true })).toBeVisible();
  await expect(page.getByText("价格填写覆盖率 50%", { exact: true })).toBeVisible();
  for (const [id, revision] of [
    [a.id, 2],
    [b.id, 3],
  ]) {
    expect(
      (
        await page.request.post(`/api/items/${id}/clearance`, {
          headers: { origin },
          data: { revision, clearedOn: "2026-10-25", disposition: "donated" },
        })
      ).ok(),
    ).toBe(true);
  }
  await page.reload();
  await expect(page.getByText(/暂无在用衣物。/)).toBeVisible();
  await expect(page.getByRole("status", { name: "当前清理数量", exact: true })).toHaveText("2 件");
  await page.getByText("自定义清理日期", { exact: true }).click();
  await page.getByLabel("清理开始日期").fill("2026-10-26");
  await page.getByRole("button", { name: "筛选清理日期", exact: true }).click();
  await expect(page.getByRole("status", { name: "当前清理数量", exact: true })).toHaveText("0 件");
  await page.screenshot({
    path: `test-results/stats-${test.info().project.name}.png`,
    fullPage: true,
  });
});
