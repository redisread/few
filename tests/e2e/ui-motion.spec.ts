import { expect, test } from "@playwright/test";

test("导航等待保留内容、键盘跳转与减少动态效果", async ({ page }) => {
  // 此处隔离网络时序；真实 API 生命周期另由 wardrobe/outfits 用例覆盖。
  await page.route("**/api/me", (route) =>
    route.fulfill({ json: { user: { name: "W".repeat(100), email: "ui@example.com" } } }),
  );
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({
      json: {
        user: { id: "ui", name: "W".repeat(100), email: "ui@example.com" },
        isDemo: false,
        revision: 0,
        scenes: [],
      },
    }),
  );
  await page.route("**/api/items*", (route) =>
    route.fulfill({ json: { items: [], revision: 0, nextCursor: null } }),
  );
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/outfits*", async (route) => {
    await held;
    await route.fulfill({
      json: {
        outfits: [],
        revision: 0,
        nextCursor: null,
        counts: { total: 0, valid: 0, invalid: 0, draft: 0, favorite: 0 },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "跳到主要内容" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByRole("button", { name: "春", exact: true }).click();
  await page.screenshot({
    path: `test-results/filter-${test.info().project.name}.png`,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page).not.toHaveURL(/season=/);
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await expect(page.getByRole("button", { name: "春", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByRole("button", { name: "春", exact: true }).click();
  await page.getByRole("button", { name: "应用筛选", exact: true }).click();
  await expect(page).toHaveURL(/season=spring/);
  await expect(page.getByRole("dialog")).not.toBeVisible();

  await page
    .getByRole("navigation", { name: "主要导航" })
    .getByRole("link", { name: "穿搭" })
    .click();
  await expect(page.locator(".navigation-feedback")).toHaveText("正在加载…");
  await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
  release();
  await expect(page.getByRole("heading", { name: "我的穿搭" })).toBeVisible();
  await expect(page.locator(".navigation-feedback")).toBeEmpty();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const button = page.getByRole("button", { name: "全部 0", exact: true });
  expect(
    await button.evaluate((node) => parseFloat(getComputedStyle(node).transitionDuration)),
  ).toBeLessThan(0.001);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "草稿 0", exact: true }).click();
  await expect(page.getByRole("button", { name: "草稿 0", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const width of [320, 375, 720, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await expect(page.getByRole("navigation", { name: "主要导航" })).toBeInViewport();
  }
  expect((await page.request.get("/icon.svg")).headers()["content-type"]).toContain(
    "image/svg+xml",
  );
});
