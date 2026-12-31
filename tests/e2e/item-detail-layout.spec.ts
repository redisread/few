import { expect, test } from "@playwright/test";

test("详情隐藏空信息但区分未知价格与零元，操作保持直达", async ({ page }) => {
  let filled = false;
  let colorName: string | null = "浅橄榄绿色";
  let colorHex: string | null = null;
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/api/assets/"))
      return route.fulfill({ path: "apps/web/public/icon.svg", contentType: "image/svg+xml" });
    const item = {
      id: "layout",
      name: "日常通勤衬衫",
      typeId: "top_shirt",
      category: "top",
      imageIds: filled ? ["one", "two", "three", "four", "five"] : [],
      imageId: null,
      seasons: filled ? ["spring", "summer", "autumn", "winter"] : [],
      sceneIds: filled ? ["work"] : [],
      colorName: filled ? colorName : null,
      colorHex,
      brand: filled ? "很长的品牌名称用于检查换行与布局" : null,
      priceFen: filled ? 0 : null,
      purchasedOn: filled ? "2026-10-01" : null,
      notes: filled ? `保留完整备注\n${"长内容不应挤入窄列或被截断。".repeat(10)}` : null,
      revision: 0,
    };
    return route.fulfill({
      json:
        path === "/api/me"
          ? { user: { id: "layout", name: "Test", email: "layout@example.com" } }
          : path === "/api/items/layout"
            ? { item }
            : path.endsWith("/impact")
              ? { outfits: [] }
              : path === "/api/items"
                ? { items: [item], totalCount: 1, currentCount: 1, revision: 0 }
                : {
                    user: { id: "layout", name: "Test", email: "layout@example.com" },
                    isDemo: false,
                    revision: 0,
                    scenes: [{ id: "work", name: "正式办公与长途商务出差场景" }],
                  },
    });
  });
  await page.goto("/items/layout");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "日常通勤衬衫" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "编辑衣物", exact: true })).toBeVisible();
  for (const label of ["颜色", "品牌", "季节", "使用场景", "购入日期"])
    await expect(dialog.locator("dt").filter({ hasText: label })).toHaveCount(0);
  await expect(dialog.locator("dd").filter({ hasText: "未填写" })).toHaveText("未填写");
  for (const label of ["复制衣物", "清理衣物", "移入回收站"])
    await expect(dialog.getByRole("button", { name: label, exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "编辑衣物", exact: true })).toBeVisible();
  filled = true;
  await page.reload();
  await expect(dialog.getByText("¥0.00", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "查看图片 5", exact: true }).click();
  await expect(dialog.locator(".detail-art img")).toHaveAttribute(
    "src",
    "/api/assets/five/content",
  );
  await expect(dialog.getByRole("button", { name: "查看图片 5", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const field = (name: string) =>
    dialog.locator("dl > div").filter({ has: page.locator("dt", { hasText: name }) });
  await expect(field("季节").locator(".item-attribute-tag")).toHaveText(["春", "夏", "秋", "冬"]);
  await expect(field("类型").locator(".item-attribute-tag")).toHaveText("衬衫");
  await expect(field("品牌").locator(".item-attribute-tag")).toHaveText(
    "很长的品牌名称用于检查换行与布局",
  );
  await expect(field("使用场景").locator(".item-attribute-tag")).toHaveText(
    "正式办公与长途商务出差场景",
  );
  await expect(field("颜色").locator(".item-color-swatch")).toHaveCount(0);
  colorHex = "#ffffff";
  await page.reload();
  await expect(field("颜色").locator(".item-color-swatch")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(field("颜色").locator(".item-color-swatch")).toHaveCSS("border-top-width", "1px");
  await expect(field("颜色")).toContainText("浅橄榄绿色");
  colorName = null;
  await page.reload();
  await expect(field("颜色").locator(".item-attribute-tag")).toHaveText("#ffffff");
  await expect(field("购买价格").locator(".item-attribute-tag")).toHaveCount(0);
  const type = await field("类型").boundingBox();
  const color = await field("颜色").boundingBox();
  expect(type).not.toBeNull();
  expect(color).not.toBeNull();
  expect(Math.abs((type?.y ?? 0) - (color?.y ?? 0))).toBeLessThan(2);
  const scene = await field("使用场景").boundingBox();
  expect(scene?.width).toBeGreaterThan((type?.width ?? 0) * 1.8);
  if ((page.viewportSize()?.width ?? 0) < 480) {
    const art = await dialog.locator(".detail-art").boundingBox();
    const name = await dialog.getByRole("heading", { name: "日常通勤衬衫" }).boundingBox();
    expect(name?.x).toBeGreaterThan((art?.x ?? 0) + (art?.width ?? 0));
    expect(name?.y).toBeLessThan((art?.y ?? 0) + (art?.height ?? 0));
  }
  await page.screenshot({
    path: `test-results/item-detail-${test.info().project.name}.png`,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 320, height: 812 });
  await page.addStyleTag({ content: "html { font-size: 24px; }" });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole("link", { name: "编辑衣物", exact: true }).click();
  await expect(page.getByLabel("衣物名称")).toHaveValue("日常通勤衬衫");
});
