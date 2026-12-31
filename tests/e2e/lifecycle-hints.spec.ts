import { expect, test } from "@playwright/test";

test("清理删除用途与实际影响清晰，零关联不显示失效提示", async ({ page }) => {
  let linked = false;
  let cleared = false;
  const item = {
    id: "hint",
    name: "日常衬衫",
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
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json:
        path === "/api/me"
          ? { user: { id: "hint", name: "Test", email: "hint@example.com" } }
          : path.endsWith("/impact")
            ? {
                item,
                revision: 0,
                outfits: linked
                  ? [{ id: "outfit", name: "通勤组合", status: "draft", summary: "衬衫" }]
                  : [],
                clearance: cleared ? { clearedOn: "2026-11-01", disposition: "donated" } : null,
              }
            : path === "/api/items/hint"
              ? { item }
              : path === "/api/items"
                ? { items: [item], totalCount: 1, currentCount: 1, revision: 0 }
                : {
                    user: { id: "hint", name: "Test", email: "hint@example.com" },
                    isDemo: false,
                    revision: 0,
                    scenes: [],
                  },
    });
  });
  await page.goto("/items/hint");
  const detail = page.getByRole("dialog", { name: "衣物详情", exact: true });
  const hint = detail.getByText("不再穿的衣物可清理，重复或误录可移入回收站");
  await expect(hint).toBeVisible();
  const box = await hint.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await page.screenshot({ path: `test-results/lifecycle-hint-${test.info().project.name}.png` });
  const action = page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: /^(清理这件衣物|恢复这件衣物|移入回收站)$/ }),
  });
  await detail.getByRole("button", { name: "清理衣物", exact: true }).click();
  await expect(action.getByText("移出当前衣橱，保留清理记录，可随时恢复。")).toBeVisible();
  await expect(action.getByText("日常衬衫", { exact: true })).toBeVisible();
  await expect(action).not.toContainText("失效");
  await expect(action).not.toContainText("0 套");
  await action.getByRole("button", { name: "取消", exact: true }).click();
  await detail.getByRole("button", { name: "移入回收站", exact: true }).click();
  await expect(action.getByText("移入回收站，可随时恢复。")).toBeVisible();
  await expect(action.getByRole("button", { name: "仅删除这件衣物" })).toBeEnabled();
  await expect(action).not.toContainText("0 套");
  await action.getByRole("button", { name: "取消", exact: true }).click();
  linked = true;
  await page.reload();
  await detail.getByRole("button", { name: "清理衣物", exact: true }).click();
  await expect(action.getByText("以下 1 套关联穿搭将失效，组合仍保留。")).toBeVisible();
  await expect(action.getByText("通勤组合", { exact: true })).toBeVisible();
  await action.getByRole("button", { name: "取消", exact: true }).click();
  await detail.getByRole("button", { name: "移入回收站", exact: true }).click();
  await expect(action.getByText("将同时移入回收站的关联穿搭（1 套）")).toBeVisible();
  await expect(
    action.getByText("仅删除衣物需先从这些穿搭中移除或替换它。其他衣物不受影响。"),
  ).toBeVisible();
  await expect(action.getByRole("button", { name: "仅删除这件衣物" })).toBeDisabled();
  await action.getByRole("button", { name: "取消", exact: true }).click();
  cleared = true;
  await page.reload();
  await detail.getByRole("button", { name: "清理衣物", exact: true }).click();
  await expect(action.getByText("衣物恢复为在用，清理记录仍保留。")).toBeVisible();
  await expect(action.getByText("以下 1 套关联穿搭将重新判断状态。")).toBeVisible();
  await expect(action).not.toContainText("将失效");
});
