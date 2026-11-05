import assert from "node:assert/strict";
import test from "node:test";
import {
  detailColumns,
  itemAttributes,
} from "../apps/mobile/src/features/wardrobe/detail-presentation.ts";

test("详情隐藏空可选字段，未知价格与免费区分", () => {
  const item = {
    typeId: "top_tshirt",
    colorName: " ",
    colorHex: null,
    brand: "",
    seasons: [],
    purchasedOn: null,
    priceFen: null,
  };
  const fields = itemAttributes(item);
  assert.equal(fields.find((field) => field.label === "类型").value, "T-shirt");
  assert.equal(
    fields.some((field) => ["颜色", "品牌", "季节", "购入日期"].includes(field.label)),
    false,
  );
  assert.equal(fields.find((field) => field.label === "购买价格").value, "未填写");
  assert.equal(
    itemAttributes({ ...item, priceFen: 0 }).find((field) => field.label === "购买价格").value,
    "¥0.00",
  );
});

test("完整属性保持长文本、四季和日历日期，小屏大字改为单列", () => {
  const fields = itemAttributes({
    typeId: "top_tshirt",
    colorName: "橄榄绿",
    colorHex: "#708238",
    brand: "长品牌".repeat(30),
    seasons: ["spring", "summer", "autumn", "winter"],
    purchasedOn: "2026-09-12",
    priceFen: 12345,
  });
  assert.equal(fields.find((f) => f.label === "品牌").value, "长品牌".repeat(30));
  assert.equal(fields.find((f) => f.label === "季节").value, "春 · 夏 · 秋 · 冬");
  assert.equal(fields.find((f) => f.label === "购入日期").value, "2026-09-12");
  assert.equal(detailColumns(343, 1), 2);
  assert.equal(detailColumns(288, 1), 2);
  assert.equal(detailColumns(288, 1.5), 1);
});

test("衣物清理记录保留目标筛选与范围，不混入其他衣物", async () => {
  const { clearanceQuery } = await import(
    "../apps/mobile/src/features/lifecycle/clearance-query.ts"
  );
  assert.equal(clearanceQuery(true, "item-a"), "/api/clearances?limit=30&scope=all&itemId=item-a");
  assert.equal(
    clearanceQuery(false, "item-a"),
    "/api/clearances?limit=30&scope=current&itemId=item-a",
  );
  assert.equal(clearanceQuery(false), "/api/clearances?limit=30&scope=current");
});

test("颜色保留名称和色码的兼容，季节逐个标签而价格仍为文字", () => {
  const item = {
    typeId: "top_tshirt",
    colorName: "橄榄绿",
    colorHex: "#708238",
    brand: "品牌",
    seasons: ["spring", "winter"],
    purchasedOn: null,
    priceFen: 0,
  };
  const fields = itemAttributes(item);
  assert.deepEqual(fields.find((f) => f.label === "季节").tags, ["春", "冬"]);
  assert.equal(fields.find((f) => f.label === "颜色").colorHex, "#708238");
  assert.deepEqual(fields.find((f) => f.label === "颜色").tags, ["橄榄绿"]);
  assert.equal(fields.find((f) => f.label === "购买价格").tags, undefined);
  assert.deepEqual(
    itemAttributes({ ...item, colorName: null }).find((f) => f.label === "颜色").tags,
    ["#708238"],
  );
  assert.equal(
    itemAttributes({ ...item, colorHex: null }).find((f) => f.label === "颜色").colorHex,
    undefined,
  );
  assert.equal(
    itemAttributes({ ...item, colorName: " ", colorHex: null }).some((f) => f.label === "颜色"),
    false,
  );
});

test("清理确认仅在有关联穿搭时说明失效数量和名称", async () => {
  const { clearanceConfirmation } = await import(
    "../apps/mobile/src/features/lifecycle/confirmation.ts"
  );
  assert.equal(clearanceConfirmation([]), "移出当前衣橱，保留清理记录，可随时恢复。");
  const message = clearanceConfirmation([{ name: "通勤组合" }, { name: "周末组合" }]);
  assert.match(message, /以下 2 套关联穿搭将失效，组合仍保留/);
  assert.match(message, /通勤组合、周末组合/);
});

test("恢复确认保留历史并按关联数量说明穿搭影响", async () => {
  const { restoreConfirmation } = await import(
    "../apps/mobile/src/features/lifecycle/confirmation.ts"
  );
  assert.equal(restoreConfirmation([]), "衣物恢复为在用，清理记录仍保留。");
  assert.match(
    restoreConfirmation([{ name: "通勤组合" }]),
    /以下 1 套关联穿搭将重新判断状态。\n通勤组合/,
  );
});
