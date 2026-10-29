import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("清理影响确认、恢复与联动删除", async ({ page, request }) => {
  const origin = "http://localhost:5173";
  const email = `lifecycle-${crypto.randomUUID()}@example.com`;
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
  const itemResponse = await page.request.post("/api/items", {
    headers: { origin },
    data: { revision: 0, item: { name: "白衬衫", typeId: "top_shirt" } },
  });
  const item = await itemResponse.json();
  const otherResponse = await page.request.post("/api/items", {
    headers: { origin },
    data: { revision: 1, item: { name: "黑长裤", typeId: "bottom_trousers" } },
  });
  const other = await otherResponse.json();
  const outfitResponse = await page.request.post("/api/outfits", {
    headers: { origin },
    data: {
      revision: 2,
      outfit: { name: "通勤组合", itemIds: [item.id, other.id], imageId: null },
    },
  });
  const outfit = await outfitResponse.json();
  await page.goto(`/items/${item.id}`);
  await page.getByRole("button", { name: "清理衣物", exact: true }).click();
  const dialog = page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: /^(清理这件衣物|恢复这件衣物|移入回收站)$/ }),
  });
  await expect(dialog.getByText("通勤组合", { exact: true })).toBeVisible();
  await dialog.getByLabel("清理原因").fill("不再合身");
  await page.request.post("/api/items", {
    headers: { origin },
    data: { revision: 3, item: { name: "另一台设备新增", typeId: "top_shirt" } },
  });
  await dialog.getByRole("button", { name: "确认清理", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("衣橱已发生变化");
  await expect(dialog.getByLabel("清理原因")).toHaveValue("不再合身");
  await expect(dialog.getByRole("button", { name: "确认清理", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "重新读取并确认影响" }).click();
  await expect(dialog.getByRole("button", { name: "确认清理", exact: true })).toBeEnabled();
  await page.screenshot({
    path: `test-results/clearance-dialog-${test.info().project.name}.png`,
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "确认清理", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const invalid = await (await page.request.get(`/api/outfits/${outfit.id}`)).json();
  expect(invalid.outfit.status).toBe("invalid");
  await page
    .getByRole("dialog", { name: "衣物详情" })
    .getByRole("button", { name: "关闭", exact: true })
    .click();
  await expect(page.getByRole("link", { name: "清理历史", exact: true })).toBeVisible({
    timeout: 1000,
  });
  await page.getByRole("link", { name: "清理历史", exact: true }).click();
  await expect(page.getByText("不再合身", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "白衬衫", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "衣物详情" }).getByText("失效", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/clearances$/);
  await expect(page.getByRole("heading", { name: "清理历史", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "恢复到衣橱", exact: true }).click();
  await dialog.getByRole("button", { name: "恢复为在用", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText("暂无已清理衣物", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "全部记录", exact: true }).click();
  await expect(page.getByText(/^已恢复为在用/)).toBeVisible();
  await page.goto(`/items/${item.id}`);
  await page.getByRole("button", { name: "移入回收站", exact: true }).click();
  await expect(dialog.getByText("通勤组合", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "仅删除这件衣物", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "删除衣物及关联穿搭", exact: true }).click();
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  expect((await page.request.get(`/api/outfits/${outfit.id}`)).status()).toBe(404);
  expect(
    (
      await page.request.post(`/api/items/${other.id}/delete`, {
        headers: { origin },
        data: { revision: 7, cascade: false },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/trash");
  await expect(page.getByRole("heading", { name: "回收站", exact: true })).toBeVisible({
    timeout: 1000,
  });
  await page
    .getByRole("region")
    .filter({ hasText: "通勤组合" })
    .getByRole("button", { name: "恢复本次删除", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").last().getByText("通勤组合", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "确认恢复", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("部分恢复完成", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("dialog").getByText("请先恢复：黑长裤", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/partial-restore-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "完成", exact: true }).click();
  expect((await page.request.get(`/api/outfits/${outfit.id}`)).status()).toBe(404);
  await expect(page.getByRole("heading", { name: "白衬衫", exact: true })).not.toBeVisible();
  await page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "黑长裤", exact: true }) })
    .getByRole("button", { name: "单项恢复", exact: true })
    .click();
  await page.getByRole("button", { name: "确认恢复", exact: true }).click();
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByText(/已删除衣物 0 件/)).toBeVisible();
  await page.getByRole("button", { name: "恢复本次删除", exact: true }).click();
  await page.getByRole("button", { name: "确认恢复", exact: true }).click();
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByRole("heading", { name: "回收站为空", exact: true })).toBeVisible();
  expect((await page.request.get(`/api/outfits/${outfit.id}`)).status()).toBe(200);
  await page.goto(`/outfits/${outfit.id}`);
  await expect(page.getByRole("button", { name: "删除穿搭", exact: true })).toBeVisible({
    timeout: 1000,
  });
  await page.getByRole("button", { name: "删除穿搭", exact: true }).click();
  await expect(
    page.getByRole("dialog").last().getByText("通勤组合", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "确认移入回收站", exact: true }).click();
  await expect(page.getByRole("heading", { name: "我的穿搭", exact: true })).toBeVisible();
  expect((await page.request.get(`/api/items/${item.id}`)).status()).toBe(200);
  expect((await page.request.get(`/api/items/${other.id}`)).status()).toBe(200);
  await page.goto("/trash?kind=outfit");
  await page.getByRole("button", { name: "单项恢复", exact: true }).click();
  await page.getByRole("button", { name: "确认恢复", exact: true }).click();
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await expect(page.getByRole("heading", { name: "回收站为空", exact: true })).toBeVisible();
});
