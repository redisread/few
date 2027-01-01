import { expect, test } from "@playwright/test";

test("安装配置与PNG图标可直接读取，身份和启动入口固定", async ({ page, request }) => {
  await page.goto("/login");
  const manifestURL = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifestURL).toBe("/manifest.webmanifest");
  const response = await request.get(manifestURL ?? "");
  expect(response.headers()["content-type"]).toContain("manifest+json");
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    name: "Few 极简衣橱",
    short_name: "Few",
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: "192x192", purpose: "any" }),
      expect.objectContaining({ sizes: "512x512", purpose: "any" }),
      expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
    ]),
  );
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const icon of [...manifest.icons, { src: apple, sizes: "180x180" }]) {
    const asset = await request.get(icon.src);
    expect(asset.ok()).toBeTruthy();
    expect(asset.headers()["content-type"]).toContain("image/png");
    const bytes = await asset.body();
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
  }
  const favicon = await page.locator('link[rel="icon"][href*="favicon.ico"]').getAttribute("href");
  expect(favicon).toBeTruthy();
  const ico = await request.get(favicon ?? "");
  expect(ico.ok()).toBeTruthy();
  const icoBytes = await ico.body();
  expect(icoBytes.readUInt16LE(2)).toBe(1);
  expect(icoBytes.readUInt16LE(4)).toBe(3);
  // 解码实际下载的Apple素材，避免文件尺寸正确却仍带白边。
  const edges = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src ?? "";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 180;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0);
    return (
      [
        [0, 0],
        [179, 0],
        [0, 179],
        [179, 179],
      ] as const
    ).map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]);
  }, apple);
  expect(edges).toEqual(Array(4).fill([18, 138, 118, 255]));
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );
});

test("断网提示不清空表单，联网恢复后保持输入且不自动提交", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("邮箱地址").fill("draft@example.com");
  await context.setOffline(true);
  await expect(page.getByRole("status")).toContainText("当前没有网络");
  await expect(page.getByLabel("邮箱地址")).toHaveValue("draft@example.com");
  await context.setOffline(false);
  await expect(page.getByText("当前没有网络", { exact: false })).not.toBeVisible();
  await expect(page.getByLabel("邮箱地址")).toHaveValue("draft@example.com");
  await expect(page).toHaveURL(/login/);
});

test("可见视口缩小时保留弹窗操作，缩放不误判键盘，深链接可关闭", async ({ page }) => {
  await page.addInitScript(() => {
    const viewport = new EventTarget();
    Object.defineProperties(viewport, {
      height: { value: window.innerHeight, writable: true },
      offsetTop: { value: 0, writable: true },
      scale: { value: 1, writable: true },
    });
    Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  });
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    return route.fulfill({
      json:
        path === "/api/me"
          ? { user: { id: "pwa", name: "PWA", email: "pwa@example.com" } }
          : path === "/api/items"
            ? { items: [], totalCount: 0, currentCount: 0, revision: 0 }
            : {
                user: { id: "pwa", name: "PWA", email: "pwa@example.com" },
                isDemo: false,
                revision: 0,
                scenes: [],
              },
    });
  });
  await page.goto("/items/new");
  const dialog = page.getByRole("dialog");
  await page.getByLabel("衣物名称").fill("保留草稿");
  await page.evaluate(() => {
    if (!window.visualViewport) throw new Error("缺少测试视口");
    Object.assign(window.visualViewport, { height: 320, offsetTop: 80 });
    window.visualViewport?.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-keyboard", "open");
  await expect
    .poll(async () => Math.round((await dialog.boundingBox())?.height ?? 0))
    .toBeLessThanOrEqual(304);
  await expect(dialog.getByRole("button", { name: "关闭", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "保存衣物", exact: true })).toBeVisible();
  const save = await dialog.getByRole("button", { name: "保存衣物", exact: true }).boundingBox();
  expect(save).not.toBeNull();
  expect((save?.y ?? 0) + (save?.height ?? 0)).toBeLessThanOrEqual(400);
  await expect(page.getByLabel("衣物名称")).toHaveValue("保留草稿");
  await page.evaluate(() => {
    if (!window.visualViewport) throw new Error("缺少测试视口");
    Object.assign(window.visualViewport, { scale: 2 });
    window.visualViewport?.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-keyboard", "closed");
  // 不保留改动，验证没有浏览器工具栏时仍能关闭深链接弹窗。
  await page.getByLabel("衣物名称").fill("");
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.addStyleTag({
    content: ":root { --safe-bottom: 34px; --safe-left: 47px; --safe-right: 47px; }",
  });
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  const apply = page.getByRole("button", { name: "应用筛选", exact: true });
  await expect(apply).toBeVisible();
  await expect
    .poll(async () => {
      const box = await apply.boundingBox();
      return box ? box.y + box.height : Number.POSITIVE_INFINITY;
    })
    .toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) - 34);
});
