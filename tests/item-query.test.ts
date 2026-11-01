import { itemQuerySchema } from "@palette/api/item-contracts";
import { expect, it } from "vitest";

it("查询兼容单季节并校验有界多季节枚举", () => {
  for (const season of ["spring", "spring,autumn", "spring,summer,autumn,winter"]) {
    expect(itemQuerySchema.parse({ season }).season).toBe(season);
  }
  expect(itemQuerySchema.parse({}).season).toBeUndefined();
  for (const season of [
    "",
    "spring,",
    "spring,invalid",
    "spring,summer,autumn,winter,spring",
    "spring OR 1=1",
  ]) {
    expect(itemQuerySchema.safeParse({ season }).success).toBe(false);
  }
});
