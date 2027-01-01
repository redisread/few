import { expect, type Page, test } from "@playwright/test";

function mockCollectionRoutes(page: Page) {
  const requests = { items: [] as string[], outfits: [] as string[] };
  void page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (url.pathname === "/api/me") {
      return route.fulfill({
        json: { user: { id: "pagination", name: "分页测试", email: "pagination@example.com" } },
      });
    }
    if (url.pathname === "/api/bootstrap") {
      return route.fulfill({
        json: {
          user: { id: "pagination", name: "分页测试", email: "pagination@example.com" },
          isDemo: false,
          revision: 0,
          scenes: [],
        },
      });
    }
    if (url.pathname === "/api/items") {
      requests.items.push(url.search);
      return route.fulfill({
        json: {
          items: Array.from({ length: 18 }, (_, index) => ({
            id: `item-${index}`,
            name: `衣物 ${index + 1}`,
            typeId: "top_tshirt",
            category: "top",
            imageId: null,
            cleared: false,
            seasons: [],
            sceneIds: [],
            colorName: null,
            brand: null,
          })),
          totalCount: 18,
          currentCount: 18,
          revision: 0,
          nextCursor: null,
        },
      });
    }
    if (url.pathname === "/api/outfits") {
      requests.outfits.push(url.search);
      return route.fulfill({
        json: {
          outfits: Array.from({ length: 18 }, (_, index) => ({
            id: `outfit-${index}`,
            name: `穿搭 ${index + 1}`,
            status: "valid",
            items: [],
            imageId: null,
            isFavorite: false,
          })),
          totalCount: 18,
          revision: 0,
          nextCursor: null,
          counts: { total: 18, valid: 18, invalid: 0, draft: 0, favorite: 0 },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return requests;
}

test.describe("桌面自适应分页", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test("衣橱第一页同步实际列数并保持页码", async ({ page }) => {
    const requests = mockCollectionRoutes(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "我的衣橱" })).toBeVisible();
    const grid = page.locator(".wardrobe-grid");
    const columns = await grid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length,
    );
    await expect
      .poll(() => new URL(page.url()).searchParams.get("limit"))
      .toBe(String(columns * 3));
    expect(
      requests.items.some(
        (query) => new URLSearchParams(query).get("limit") === String(columns * 3),
      ),
    ).toBe(true);
    expect(new URL(page.url()).searchParams.get("page")).toBe("1");
  });

  test("穿搭第一页同步实际列数并保持页码", async ({ page }) => {
    const requests = mockCollectionRoutes(page);
    await page.goto("/outfits");
    await expect(page.getByRole("heading", { name: "我的穿搭" })).toBeVisible();
    const grid = page.locator(".outfit-grid");
    const columns = await grid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length,
    );
    await expect
      .poll(() => new URL(page.url()).searchParams.get("limit"))
      .toBe(String(columns * 3));
    expect(
      requests.outfits.some(
        (query) => new URLSearchParams(query).get("limit") === String(columns * 3),
      ),
    ).toBe(true);
    expect(new URL(page.url()).searchParams.get("page")).toBe("1");
  });
});
