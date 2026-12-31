import { expect, test } from "@playwright/test";

for (const path of [
  "/items/stable",
  "/items/stable/edit",
  "/outfits/stable",
  "/outfits/stable/edit",
]) {
  test(`加载完成保留外壳、尺寸和焦点 ${path}`, async ({ page }) => {
    const item = {
      id: "stable",
      name: "稳定衬衫",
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
    const outfit = {
      id: "stable",
      name: "稳定穿搭",
      items: [],
      imageId: null,
      isFavorite: false,
      status: "draft",
      revision: 0,
    };
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url()).pathname;
      if (url === "/api/items/stable" || url === "/api/outfits/stable") await gate;
      const json =
        url === "/api/me"
          ? { user: { id: "stable", name: "Test", email: "test@example.com" } }
          : url === "/api/items"
            ? { items: [item], revision: 0, totalCount: 1, currentCount: 1 }
            : url === "/api/outfits"
              ? {
                  outfits: [outfit],
                  revision: 0,
                  counts: { total: 1, valid: 0, invalid: 0, draft: 1, favorite: 0 },
                }
              : url === "/api/items/stable"
                ? { item }
                : url === "/api/outfits/stable"
                  ? { outfit }
                  : url.endsWith("/impact")
                    ? { outfits: [] }
                    : {
                        user: { id: "stable", name: "Test", email: "test@example.com" },
                        isDemo: false,
                        revision: 0,
                        scenes: [],
                      };
      await route.fulfill({ json });
    });
    await page.goto(path);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("status")).toContainText("正在加载");
    // 等待首次入场结束，再测加载内容替换是否移动外壳。
    await expect
      .poll(() =>
        dialog.evaluate((el) => el.getAnimations().filter((a) => a.playState === "running").length),
      )
      .toBe(0);
    const before = await dialog.boundingBox();
    const artBefore =
      path === "/items/stable" ? await dialog.locator(".detail-art").boundingBox() : null;
    await dialog.evaluate((el) => {
      el.setAttribute("data-test-shell", "original");
    });
    await page.locator('[data-slot="dialog-overlay"]').evaluate((el) => {
      el.setAttribute("data-test-overlay", "original");
    });
    await dialog.getByRole("button", { name: "关闭", exact: true }).focus();
    release();
    if (path.endsWith("/edit"))
      await expect(
        page.getByLabel(path.includes("outfits") ? "穿搭名称" : "衣物名称"),
      ).toBeVisible();
    else
      await expect(
        dialog.getByRole("link", {
          name: path.includes("outfits") ? "编辑穿搭" : "编辑衣物",
          exact: true,
        }),
      ).toBeVisible();
    await expect(dialog).toHaveAttribute("data-test-shell", "original");
    await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveAttribute(
      "data-test-overlay",
      "original",
    );
    const after = await dialog.boundingBox();
    if (artBefore) {
      const artAfter = await dialog.locator(".detail-art").boundingBox();
      for (const key of ["x", "y", "width", "height"] as const)
        expect(Math.abs((artAfter?.[key] ?? 0) - artBefore[key])).toBeLessThan(2);
    }
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    for (const key of ["x", "y", "width", "height"] as const)
      expect(Math.abs((after?.[key] ?? 0) - (before?.[key] ?? 0))).toBeLessThan(2);
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.screenshot({
      path: `test-results/stable-${path.replaceAll("/", "-")}-${test.info().project.name}.png`,
      animations: "disabled",
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(page).not.toHaveURL(new RegExp(`${path}$`));
  });
}
