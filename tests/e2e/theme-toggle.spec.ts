import { expect, test } from "@playwright/test";
import setup from "./setup";

test.beforeEach(async () => {
  await setup();
});

test("SleepyThemeToggle switches, persists, and exposes its accessible state", async ({ page }) => {
  await page.goto("/login");
  const toggle = page.getByRole("switch", { name: "切换夜间模式" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#121416");
  await toggle.hover();
  await expect(page.locator(".sleepy-eye-peek")).toBeVisible();

  await page.reload();
  const restored = page.getByRole("switch", { name: "切换夜间模式" });
  await expect(restored).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await restored.focus();
  await expect(restored).toBeFocused();
  await page.keyboard.press("Space");
  await expect(restored).toHaveAttribute("aria-checked", "false");
});

test("SleepyThemeToggle respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/login");
  const toggle = page.getByRole("switch", { name: "切换夜间模式" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
