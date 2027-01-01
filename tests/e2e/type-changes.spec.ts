import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("类型变更统一处理在用与回收站穿搭", async ({ page, request }) => {
  const origin = "http://localhost:5173";
  const email = `type-change-${crypto.randomUUID()}@example.com`;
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
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, { headers: { origin }, data });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const a = await post("/api/items", {
    revision: 0,
    item: { name: "白衬衫", typeId: "top_shirt" },
  });
  const b = await post("/api/items", {
    revision: 1,
    item: { name: "黑长裤", typeId: "bottom_trousers" },
  });
  const one = await post("/api/outfits", {
    revision: 2,
    outfit: { name: "在用组合", itemIds: [a.id, b.id], imageId: null },
  });
  const two = await post("/api/outfits", {
    revision: 3,
    outfit: { name: "旧组合", itemIds: [a.id, b.id], imageId: null },
  });
  await post(`/api/outfits/${two.id}/delete`, { revision: 4 });
  await page.goto(`/items/${a.id}`);
  await page
    .getByRole("dialog", { name: "衣物详情" })
    .getByRole("link", { name: /在用组合/ })
    .click();
  await page
    .getByRole("dialog", { name: "在用组合" })
    .getByRole("link", { name: /白衬衫/ })
    .click();
  await page.getByRole("link", { name: "编辑衣物", exact: true }).click();
  const itemEditor = page.getByRole("dialog", { name: "编辑衣物" });
  await itemEditor.getByRole("button", { name: "下装", exact: true }).click();
  await itemEditor.getByRole("button", { name: "半身裙", exact: true }).click();
  await page.getByRole("button", { name: "保存衣物", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 1000 });
  await expect(dialog.getByText("回收站中的穿搭", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "确认全部修改", exact: true })).toBeDisabled();
  async function resolve() {
    await dialog
      .getByRole("group", { name: "在用组合", exact: true })
      .getByRole("checkbox", { name: "黑长裤", exact: true })
      .uncheck();
    await dialog
      .getByRole("group", { name: "旧组合", exact: true })
      .getByRole("checkbox", { name: "白衬衫", exact: true })
      .uncheck();
  }
  await resolve();
  await post("/api/items", { revision: 5, item: { name: "新单品", typeId: "top_shirt" } });
  await dialog.getByRole("button", { name: "确认全部修改", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("衣橱已发生变化");
  await dialog.getByRole("button", { name: "重新读取全部影响", exact: true }).click();
  await expect(
    dialog
      .getByRole("group", { name: "在用组合", exact: true })
      .getByRole("checkbox", { name: "黑长裤", exact: true }),
  ).toBeChecked();
  await resolve();
  await page.screenshot({
    path: `test-results/type-change-${test.info().project.name}.png`,
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "确认全部修改", exact: true }).click();
  await expect(page.getByRole("heading", { name: "白衬衫", exact: true })).toBeVisible();
  const changed = await (await page.request.get(`/api/items/${a.id}`)).json();
  expect(changed.item.typeId).toBe("bottom_skirt");
  const outfit = await (await page.request.get(`/api/outfits/${one.id}`)).json();
  expect(outfit.outfit.items.map((row: { id: string }) => row.id)).toEqual([a.id]);
  expect((await page.request.get(`/api/items/${b.id}`)).status()).toBe(200);
  expect((await page.request.get(`/api/outfits/${two.id}`)).status()).toBe(404);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "在用组合" })).toBeVisible();
});
