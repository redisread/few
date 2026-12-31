import { expect, test } from "@playwright/test";

test("慢详情立即显示可关闭弹窗，返回不重读列表，详情与编辑复用", async ({ page }) => {
  const item = {
    id: "responsive",
    name: "响应衬衫",
    typeId: "top_shirt",
    category: "top",
    imageIds: [],
    imageId: null,
    seasons: [],
    sceneIds: [],
    colorName: null,
    colorHex: null,
    brand: null,
    priceFen: null,
    purchasedOn: null,
    notes: null,
    revision: 0,
  };
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  let lists = 0;
  let details = 0;
  let bootstraps = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/items/responsive") {
      details++;
      await blocked;
    }
    if (path === "/api/items") lists++;
    if (path === "/api/bootstrap") bootstraps++;
    const json =
      path === "/api/me"
        ? { user: { id: "test", name: "Test", email: "test@example.com" } }
        : path === "/api/items"
          ? { items: [item], revision: 0, totalCount: 1, currentCount: 1, nextCursor: null }
          : path.endsWith("/impact")
            ? { outfits: [] }
            : path === "/api/items/responsive"
              ? { item }
              : {
                  user: { id: "test", name: "Test", email: "test@example.com" },
                  isDemo: false,
                  revision: 0,
                  scenes: [],
                };
    await route.fulfill({ json });
  });
  await page.goto("/");
  await page.getByRole("link", { name: /响应衬衫/ }).click();
  await expect(page.getByRole("dialog", { name: "衣物详情" })).toBeVisible({ timeout: 1200 });
  await expect(page.getByRole("dialog").getByRole("heading", { name: "响应衬衫" })).toBeVisible();
  await page.screenshot({
    path: `test-results/responsive-pending-${test.info().project.name}.png`,
    animations: "disabled",
  });
  await expect.poll(() => details).toBe(1);
  const aborted = page.waitForEvent("requestfailed", {
    predicate: (request) => request.url().endsWith("/api/items/responsive"),
  });
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await aborted;
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 1200 });
  expect(lists).toBe(1);
  release();
  await page.getByRole("link", { name: /响应衬衫/ }).click();
  await page.getByRole("link", { name: "编辑衣物", exact: true }).click();
  await expect(page.getByLabel("衣物名称")).toHaveValue("响应衬衫");
  expect(details).toBe(2);
  expect(bootstraps).toBe(1);
  expect(lists).toBe(1);
});

test("其他标签页切换账号后不复用原账号缓存", async ({ page, context }) => {
  let account = "A";
  await context.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/auth/sign-in/email")) account = "B";
    const user = { id: account, name: account, email: `${account}@example.com` };
    const item = {
      id: account,
      name: `${account}衣物`,
      typeId: "top_shirt",
      category: "top",
      imageId: null,
      seasons: [],
      sceneIds: [],
    };
    const json =
      path === "/api/items"
        ? { items: [item], totalCount: 1, currentCount: 1, revision: 0 }
        : path === "/api/me" || path.includes("/auth/")
          ? { user, token: "test-only" }
          : { user, isDemo: false, revision: 0, scenes: [] };
    await route.fulfill({ json });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "A衣物" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/login");
  await other.getByLabel("邮箱地址").fill("B@example.com");
  await other.getByLabel("密码", { exact: true }).fill("test-only-password");
  await other.getByRole("button", { name: "进入我的衣橱", exact: true }).click();
  await expect(other.getByRole("heading", { name: "B衣物" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "B衣物" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A衣物" })).toHaveCount(0);
});

test("直接详情失败局部重试，列表后台刷新失败保留内容", async ({ page }) => {
  const item = {
    id: "direct",
    name: "原有衣物",
    typeId: "top_shirt",
    category: "top",
    imageIds: [],
    imageId: null,
    seasons: [],
    sceneIds: [],
    revision: 0,
  };
  let detailFails = true;
  let listFails = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if ((path === "/api/items/direct" && detailFails) || (path === "/api/items" && listFails)) {
      await route.fulfill({ status: 503, json: { message: "暂时不可用" } });
      return;
    }
    await route.fulfill({
      json:
        path === "/api/me"
          ? { user: { id: "direct-user", name: "Test", email: "test@example.com" } }
          : path === "/api/items"
            ? { items: [item], totalCount: 1, currentCount: 1, revision: 0 }
            : path === "/api/items/direct"
              ? { item }
              : path.endsWith("/impact")
                ? { outfits: [] }
                : {
                    user: { id: "direct-user", name: "Test", email: "test@example.com" },
                    isDemo: false,
                    revision: 0,
                    scenes: [],
                  },
    });
  });
  await page.clock.install();
  await page.goto("/items/direct");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("暂时无法读取");
  await page.getByRole("dialog").evaluate((el) => el.setAttribute("data-retry-shell", "original"));
  detailFails = false;
  await page.getByRole("button", { name: "重试", exact: true }).click();
  await expect(page.getByRole("link", { name: "编辑衣物", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveAttribute("data-retry-shell", "original");
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  listFails = true;
  await page.clock.fastForward(61_000);
  await expect(page.getByText("暂时无法更新，已保留当前内容。", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "原有衣物" })).toBeVisible();
});
