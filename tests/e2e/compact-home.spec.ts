import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(() => setup());
test("主页标题仅供辅助技术，工具栏紧凑且操作完整", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "进入演示", exact: true }).click();
  await expect(page.getByRole("heading", { name: "我的衣橱", exact: true })).toBeAttached();
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of [
      ["/", "我的衣橱"],
      ["/outfits", "我的穿搭"],
      ["/stats", "衣橱统计"],
    ] as const) {
      await page.goto(path);
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeAttached();
      const box = await heading.boundingBox();
      expect(box?.height).toBeLessThanOrEqual(1);
      await expect(page.locator(".eyebrow")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (path === "/") {
        const search = page.getByRole("textbox", { name: "搜索衣物" });
        await expect(search).toBeVisible();
        const add = page.getByRole("link", { name: "添加衣物", exact: true });
        await expect(add).toBeVisible();
        await expect(page.getByRole("link", { name: "清理历史", exact: true })).toBeVisible();
        if (width === 1440) {
          const addBox = await add.boundingBox();
          const searchBox = await search.boundingBox();
          if (!addBox || !searchBox) throw new Error("工具栏未显示");
          expect(Math.abs(addBox.y - searchBox.y)).toBeLessThan(25);
        }
        const filter = page.getByRole("button", { name: "筛选", exact: true });
        const addBounds = await add.boundingBox();
        const filterBounds = await filter.boundingBox();
        if (!addBounds || !filterBounds) throw new Error("操作按钮未显示");
        expect(Math.abs(addBounds.y - filterBounds.y)).toBeLessThan(3);
        await filter.click();
        await expect(page.getByRole("button", { name: "应用筛选", exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
        await add.click();
        await expect(page.getByRole("dialog")).toBeVisible();
      } else if (path === "/outfits") {
        await page.getByRole("button", { name: /^收藏 / }).click();
        await expect(page).toHaveURL(/filter=favorite/);
        await expect(page.getByRole("button", { name: /^收藏 / })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await page.getByRole("link", { name: "新建穿搭", exact: true }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
      } else {
        await expect(page.getByRole("region", { name: "当前衣橱", exact: true })).toBeVisible();
      }
    }
  }
});
