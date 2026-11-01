import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("季节多选任一匹配、刷新保留、单独清空且选衣不丢已选项", async ({ page }) => {
  const origin = "http://localhost:5173";
  const email = `season-${crypto.randomUUID()}@example.com`;
  const password = "season-browser-password";
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password, name: "季节测试" },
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
  expect(
    (
      await page.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).ok(),
  ).toBeTruthy();
  await page.request.post("/api/bootstrap", { headers: { origin }, data: {} });
  for (const [revision, [name, seasons]] of [
    ["春衣", ["spring"]],
    ["秋衣", ["autumn"]],
    ["春秋衣", ["spring", "autumn"]],
    ["冬衣", ["winter"]],
  ].entries()) {
    expect(
      (
        await page.request.post("/api/items", {
          headers: { origin },
          data: { revision, item: { name, seasons, typeId: "top_shirt" } },
        })
      ).status(),
    ).toBe(201);
  }
  await page.goto("/?q=衣");
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  const group = page.getByRole("group", { name: "季节（可多选）" });
  await group.getByRole("button", { name: "春", exact: true }).click();
  await group.getByRole("button", { name: "秋", exact: true }).click();
  await expect(group.getByRole("button", { name: "春", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "应用筛选", exact: true }).click();
  await expect(page).toHaveURL(/season=spring%2Cautumn/);
  await expect(page.getByText("3 件衣物", { exact: false })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^筛选/ }).click();
  await expect(group.getByRole("button", { name: "秋", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await group.getByRole("button", { name: "春", exact: true }).click();
  await expect(group.getByRole("button", { name: "春", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await group.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByRole("button", { name: "应用筛选", exact: true }).click();
  await expect(page).not.toHaveURL(/season=/);
  await expect(page).toHaveURL(/q=/);
  await expect(page.getByText("4 件衣物", { exact: false })).toBeVisible();
  await page.goto("/outfits/new");
  await page.getByRole("button", { name: "选择上装", exact: true }).click();
  await group.getByRole("button", { name: "春", exact: true }).click();
  await group.getByRole("button", { name: "秋", exact: true }).click();
  await expect(page.getByLabel("秋衣", { exact: true })).toBeVisible();
  await expect(page.getByLabel("春衣", { exact: true })).toBeVisible();
  await expect(page.getByLabel("冬衣", { exact: true })).not.toBeVisible();
  await page.getByLabel("春衣", { exact: true }).check();
  await group.getByRole("button", { name: "春", exact: true }).click();
  await expect(page.getByLabel("春衣", { exact: true })).not.toBeVisible();
  await group.getByRole("button", { name: "全部", exact: true }).click();
  await expect(page.getByLabel("春衣", { exact: true })).toBeChecked();
});
