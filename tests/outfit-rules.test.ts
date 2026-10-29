import type { Category } from "@palette/api/garment-types";
import { expect, it } from "vitest";
import { inspectOutfit } from "../apps/web/src/domain/outfit-rules";

const garments = (...categories: Category[]) =>
  categories.map((category, index) => ({ id: String(index), category }));
it("完整性允许连体叠穿，空组合是草稿，清理优先于草稿", () => {
  expect(inspectOutfit([]).status).toBe("draft");
  expect(inspectOutfit(garments("top", "bottom", "shoes")).status).toBe("valid");
  expect(inspectOutfit(garments("onepiece", "shoes", "top", "bottom")).status).toBe("valid");
  expect(inspectOutfit([{ id: "cleared", category: "accessory", cleared: true }]).status).toBe(
    "invalid",
  );
  expect(inspectOutfit(garments("top", "bottom")).status).toBe("draft");
});
it("上装允许3件，裤装连体鞋各1件，配饰内衣可多件", () => {
  expect(
    inspectOutfit(garments("top", "top", "top", "accessory", "accessory", "underwear", "underwear"))
      .conflicts,
  ).toEqual([]);
  expect(
    inspectOutfit(garments("top", "top", "top", "top", "shoes", "shoes")).conflicts.map(
      (conflict) => conflict.category,
    ),
  ).toEqual(["top", "shoes"]);
});
it("缺失提示排除已有部位，并去掉更复杂的重复补全方案", () => {
  expect(inspectOutfit(garments("top", "bottom")).missingGroups).toEqual([["shoes"]]);
  expect(inspectOutfit(garments("onepiece")).missingGroups).toEqual([["shoes"]]);
  expect(inspectOutfit(garments("shoes")).missingGroups).toEqual([["top", "bottom"], ["onepiece"]]);
  expect(inspectOutfit(garments("onepiece", "shoes")).missingGroups).toEqual([]);
});
