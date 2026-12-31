import { expect, test } from "@playwright/test";

// Read-only API fixtures isolate modal navigation and keyboard behavior from authentication.
for (const manual of [false, true]) {
  test(`衣物弹窗与搜索连续输入（手动提交=${manual}）`, async ({ page }) => {
    const item = {
      id: "test-item",
      name: "原稿衬衫",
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
    let releaseSearch = () => {};
    const heldSearch = new Promise<void>((resolve) => {
      releaseSearch = resolve;
    });
    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path.endsWith("/items") && url.searchParams.get("q") === "A") await heldSearch;
      const body = path.endsWith("/me")
        ? { user: { id: "ui", name: "UI", email: "ui@example.com", emailVerified: true } }
        : path.endsWith("/impact")
          ? {
              item,
              outfits: [
                { id: "related", name: "关联组合", status: "draft", summary: "还缺：下装、鞋履" },
              ],
              revision: 0,
              clearance: null,
            }
          : path.endsWith("/outfits/related")
            ? {
                outfit: {
                  id: "related",
                  name: "关联组合",
                  status: "draft",
                  items: [{ ...item, cleared: false }],
                  imageId: null,
                  isFavorite: false,
                  revision: 0,
                },
              }
            : path.endsWith("/test-item")
              ? { item }
              : path.endsWith("/items")
                ? { items: [item], revision: 0, nextCursor: null, totalCount: 1, currentCount: 1 }
                : {
                    user: { id: "ui", name: "UI", email: "ui@example.com" },
                    isDemo: false,
                    revision: 0,
                    scenes: [],
                  };
      await route.fulfill({ json: body });
    });
    await page.goto("/?q=衬衫");
    await page.getByRole("link", { name: /原稿衬衫/ }).click();
    const detail = page.getByRole("dialog", { name: "衣物详情" });
    await expect(detail).toBeVisible();
    await expect(detail.getByText("关联穿搭")).toBeVisible();
    await detail.getByRole("link", { name: /关联组合/ }).click();
    await expect(page.getByRole("dialog", { name: "关联组合" })).toBeVisible();
    await page
      .getByRole("dialog", { name: "关联组合" })
      .getByRole("link", { name: /原稿衬衫/ })
      .click();
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "关联组合" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toBeVisible();
    await expect(page).toHaveURL(/q=/);
    await detail.getByRole("link", { name: "编辑衣物" }).click();
    const editor = page.getByRole("dialog", { name: "编辑衣物" });
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel("衣物名称")).toHaveValue("原稿衬衫");
    await editor.getByLabel("备注").fill("保留输入");
    await expect(editor.getByRole("heading", { name: "编辑衣物" })).toBeInViewport();
    await expect(editor.getByRole("button", { name: "保存衣物" })).toBeInViewport();
    await page.screenshot({
      path: `test-results/item-editor-aligned-${test.info().project.name}.png`,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
    await expect(page.getByLabel("搜索衣物")).toHaveValue("衬衫");
    await expect(page.getByRole("link", { name: /原稿衬衫/ })).not.toHaveAttribute(
      "tabindex",
      "-1",
    );
    const search = page.getByLabel("搜索衣物");
    const requestA = page.waitForRequest(
      (request) => new URL(request.url()).searchParams.get("q") === "A",
    );
    await search.fill("A");
    if (manual) await search.press("Enter");
    await requestA;
    await search.fill("ABC");
    releaseSearch();
    await expect(search).toHaveValue("ABC");
    await expect(page).toHaveURL(/q=ABC/);
    await expect(search).toHaveValue("ABC");
  });
}
