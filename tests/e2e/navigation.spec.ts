import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`共享导航：滑动、连续切换与响应式（${reducedMotion}）`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.route("**/api/me", (route) =>
      route.fulfill({ json: { user: { name: "导航测试", email: "nav@example.com" } } }),
    );
    await page.route("**/api/bootstrap", (route) =>
      route.fulfill({
        json: {
          user: { id: "nav", name: "导航测试", email: "nav@example.com" },
          isDemo: false,
          revision: 0,
          scenes: [],
        },
      }),
    );
    await page.route("**/api/items*", (route) =>
      route.fulfill({ json: { items: [], revision: 0, nextCursor: null } }),
    );
    await page.route("**/api/outfits*", (route) =>
      route.fulfill({
        json: {
          outfits: [],
          revision: 0,
          nextCursor: null,
          counts: { total: 0, valid: 0, invalid: 0, draft: 0, favorite: 0 },
        },
      }),
    );
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/stats*", async (route) => {
      await held;
      await route.abort();
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "主要导航", includeHidden: true });
    const pill = nav.locator(".nav-pill");
    await expect(pill).toHaveCount(1);
    const from = (await pill.boundingBox())?.x ?? -1;
    const target = (await nav.getByRole("link", { name: "统计" }).boundingBox())?.x ?? -1;
    // 采样实际绘制位置，确认存在移动中间帧，而不只检查CSS类或终态。
    const frames = page.evaluate(async () => {
      const samples: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 600) {
        await new Promise(requestAnimationFrame);
        const element = document.querySelector(".app-navigation .nav-pill");
        if (element) samples.push(element.getBoundingClientRect().x);
      }
      return samples;
    });
    try {
      await nav.getByRole("link", { name: "统计" }).click();
      await expect(nav.getByRole("link", { name: "统计" })).toHaveAttribute(
        "data-selected",
        "true",
      );
      await expect(nav.getByRole("link", { name: "衣橱" })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
      const positions = await frames;
      const intermediate = positions.filter((x) => x > from + 2 && x < target - 2);
      if (reducedMotion === "reduce") expect(intermediate).toHaveLength(0);
      else expect(intermediate.length).toBeGreaterThan(1);
      // 中断慢请求，连续选择两个栏目，最终只高亮最后一个。
      await nav.getByRole("link", { name: "穿搭" }).click();
      await nav.getByRole("link", { name: "衣橱" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(pill).toHaveCount(1);
      for (const width of [320, 767, 768, 1024]) {
        await page.setViewportSize({ width, height: 812 });
        await expect
          .poll(async () => {
            const a = await pill.boundingBox();
            const b = await nav.getByRole("link", { name: "衣橱" }).boundingBox();
            return a && b
              ? Math.abs(a.x - b.x) +
                  Math.abs(a.y - b.y) +
                  Math.abs(a.width - b.width) +
                  Math.abs(a.height - b.height)
              : 999;
          })
          .toBeLessThan(2);
      }
      await page.goto("/ITEMS/new/");
      await expect(nav.getByRole("link", { name: "衣橱", includeHidden: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(page.locator(".nav-pill")).toHaveCount(1);
      await page.goto("/OUTFITS/");
      await expect(nav.getByRole("link", { name: "穿搭" })).toHaveAttribute("aria-current", "page");
      await page.goto("/items/new");
      await expect(page).toHaveURL(/\/items\/new\/?$/i);
      await expect(nav.getByRole("link", { name: "衣橱", includeHidden: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await page.screenshot({
        path: `test-results/navigation-${test.info().project.name}-${reducedMotion}.png`,
        animations: "disabled",
      });
    } finally {
      release();
    }
  });
}
