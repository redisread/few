import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { serveWeb } from "../scripts/serve-web.mjs";
import { localApiPrefix, localWebOrigin } from "../src/web-account.js";
import { account, password } from "./local-accounts.mjs";

assert.ok(process.argv[2], "pass the unpacked NSH Web bundle");
const first = await account();
const browser = await chromium.launch();
const screenshots = fileURLToPath(new URL("../../../tasks/screenshots/", import.meta.url));
await mkdir(screenshots, { recursive: true });
let server;
try {
  server = await serveWeb(process.argv[2]);
  const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const typeControl = page.getByRole("combobox", { name: "衣物类型", exact: true });
  const field = (label) =>
    page.locator("input,textarea").and(page.getByLabel(label, { exact: true }));
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const screenshot = (name, fullPage = false) =>
    page.screenshot({ path: `${screenshots}/${name}.png`, fullPage });
  const selectDate = async (label, value) => {
    await page.getByRole("combobox", { name: new RegExp(`^${label}(，.*)?$`) }).click();
    const target = page.getByRole("button", { name: value, exact: true });
    for (let month = 0; month < 12 && !(await target.isVisible().catch(() => false)); month += 1) {
      await button("上个月").click();
    }
    await expect(target).toBeVisible();
    await target.click();
  };

  await page.goto(localWebOrigin);
  await field("邮箱地址").fill(first);
  await field("密码").fill(password);
  await button("登录").click();
  await expect(page.getByText("我的衣橱", { exact: true })).toBeVisible();
  await button("录入衣物").click();
  await expect(heading("录入衣物")).toBeVisible();
  await screenshot("task20-b2-web-create-form-375x667");

  let createRequests = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === `${localApiPrefix}/api/items`
    ) {
      createRequests += 1;
    }
  });

  const assertInViewport = async (locator, description) => {
    await expect
      .poll(
        async () => {
          const box = await locator.boundingBox();
          return Boolean(box && box.y >= 0 && box.y + box.height <= 667);
        },
        { timeout: 2_000 },
      )
      .toBe(true);
    const box = await locator.boundingBox();
    assert.ok(box, `${description} has a layout box`);
  };

  await button("保存衣物").click();
  await expect(page.getByText("请填写衣物名称", { exact: true })).toBeVisible();
  await expect(page.getByText("请选择衣物类型", { exact: true })).toBeVisible();
  await expect(page.getByText("请检查标红字段", { exact: true })).toBeVisible();
  await expect(field("衣物名称")).toBeFocused();
  await assertInViewport(field("衣物名称"), "name field after empty-form validation");
  await assertInViewport(typeControl, "type field after empty-form validation");
  assert.equal(createRequests, 0, "empty form must not call create-item");
  await page.mouse.wheel(0, -2_000);
  await screenshot("task20-b2-web-create-validation-errors-375x667");

  await field("衣物名称").fill("字段校验衬衫");
  await button("保存衣物").click();
  await expect(page.getByText("请选择衣物类型", { exact: true })).toBeVisible();
  await expect(typeControl).toBeFocused();
  await assertInViewport(typeControl, "type field after name-only validation");
  assert.equal(createRequests, 0, "name-only form must not call create-item");

  await typeControl.click();
  await expect(typeControl).toBeVisible();
  await typeControl.fill("shirt");
  await expect(page.getByText("上装", { exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "衬衫", exact: true })).toBeVisible();
  await screenshot("task20-b2-web-type-selection-expanded-375x667");
  await page.getByRole("option", { name: "衬衫", exact: true }).click();
  await field("购买价格（元）").fill("12.345");
  await button("保存衣物").click();
  await expect(
    page.getByText("购买价格请填写非负金额，最多两位小数。", { exact: true }),
  ).toBeVisible();
  assert.equal(createRequests, 0, "invalid price must not call create-item");

  await field("品牌").fill("字段校验品牌");
  await field("购买价格（元）").fill("12.34");
  await field("备注").fill("字段校验备注");
  await button("春").click();
  await selectDate("购入日期", "2026-10-24");
  await button("选择颜色").click();
  const blue = page.getByTestId("palette-color-5F8DCB");
  await expect(blue).toBeVisible();
  const blueBox = await blue.boundingBox();
  assert.ok(blueBox && blueBox.width >= 44 && blueBox.height >= 44, "color dots are at least 44pt");
  await screenshot("task20-b2-web-color-grid-375x667");
  await page.getByLabel("蓝色", { exact: true }).click();
  await expect(page.getByText("当前颜色 #5F8DCB", { exact: true })).toBeVisible();
  await button("自定义颜色（十六进制）").click();
  await field("颜色代码（#RRGGBB）").fill("#1234");
  await button("收起自定义颜色").click();
  await button("保存衣物").click();
  await expect(
    page.getByText("颜色代码请填写六位十六进制值（#RRGGBB）。", { exact: true }),
  ).toBeVisible();
  await expect(field("颜色代码（#RRGGBB）")).toBeVisible();
  await expect(field("颜色代码（#RRGGBB）")).toBeFocused();
  await assertInViewport(
    field("颜色代码（#RRGGBB）"),
    "hex field after collapsed custom-color validation",
  );
  await button("收起自定义颜色").click();
  await expect(field("颜色代码（#RRGGBB）")).toBeVisible();
  await expect(field("颜色代码（#RRGGBB）")).toBeFocused();
  assert.equal(createRequests, 0, "invalid hex must not call create-item");
  await field("颜色代码（#RRGGBB）").press("End");
  for (const digit of ["5", "6"]) {
    await field("颜色代码（#RRGGBB）").type(digit);
    await expect(field("颜色代码（#RRGGBB）")).toHaveValue(`#1234${digit === "5" ? "5" : "56"}`);
    await expect(field("颜色代码（#RRGGBB）")).toBeVisible();
    await expect(field("颜色代码（#RRGGBB）")).toBeFocused();
    await assertInViewport(field("颜色代码（#RRGGBB）"), `hex field after typing ${digit}`);
    assert.equal(createRequests, 0, `typing ${digit} must not call create-item`);
  }
  await expect(page.getByText("当前颜色 #123456", { exact: true })).toBeVisible();
  await button("保存衣物").click();
  await expect(heading("字段校验衬衫")).toBeVisible();
  await expect(page.getByText("蓝色", { exact: true })).toBeVisible();
  await expect(page.getByText("#123456", { exact: true })).toBeVisible();
  await expect(page.getByText("字段校验品牌", { exact: true })).toBeVisible();
  await expect(page.getByText("2026年10月24日", { exact: true })).toBeVisible();
  await expect(page.getByText("12.34", { exact: true })).toBeVisible();
  await expect(page.getByText("字段校验备注", { exact: true })).toBeVisible();
  await expect(page.locator("body")).toContainText("季节");
  await expect(page.locator("body")).toContainText("春");

  const itemId = new URL(page.url()).hash.match(/^#item=([^:]+)$/)?.[1];
  assert.ok(itemId, `created item URL missing id: ${page.url()}`);
  const savedResponse = await page.request.get(
    `${localWebOrigin}${localApiPrefix}/api/items/${itemId}`,
  );
  assert.equal(savedResponse.status(), 200);
  const saved = (await savedResponse.json()).item;
  assert.deepEqual(
    {
      brand: saved.brand,
      colorName: saved.colorName,
      colorHex: saved.colorHex,
      purchasedOn: saved.purchasedOn,
      priceFen: saved.priceFen,
      notes: saved.notes,
      seasons: saved.seasons,
    },
    {
      brand: "字段校验品牌",
      colorName: "蓝色",
      colorHex: "#123456",
      purchasedOn: "2026-10-24",
      priceFen: 1234,
      notes: "字段校验备注",
      seasons: ["spring"],
    },
  );

  await page.reload();
  await expect(heading("字段校验衬衫")).toBeVisible();
  for (const value of [
    "蓝色",
    "#123456",
    "字段校验品牌",
    "2026年10月24日",
    "12.34",
    "字段校验备注",
  ]) {
    await expect(page.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(page.locator("body")).toContainText("季节");
  await expect(page.locator("body")).toContainText("春");
  await button("编辑衣物").click();
  await expect(field("颜色代码（#RRGGBB）")).toHaveValue("#123456");
  await button("返回衣物详情").click();
  assert.equal(createRequests, 1, "only the valid form may call create-item");
  console.log("NSH 衣物录入字段级校验、首错定位、可选字段保存与刷新持久化通过");
} finally {
  await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
