import { describe, expect, it } from "vitest";
import { itemInputSchema } from "../src/shared/item-input";

describe("衣物录入边界", () => {
  const valid = { name: "白色衬衫", typeId: "top_shirt", seasons: [], sceneIds: [] };
  it("未填价格与免费购入保持不同", () => {
    expect(itemInputSchema.parse(valid).priceFen).toBeNull();
    expect(itemInputSchema.parse({ ...valid, priceFen: 0 }).priceFen).toBe(0);
    for (const priceFen of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(itemInputSchema.safeParse({ ...valid, priceFen }).success).toBe(false);
    }
  });
  it("只接受真实日期、固定类型和非空名称", () => {
    for (const patch of [
      { name: "　 " },
      { typeId: "other" },
      { purchasedOn: "2025-02-29" },
      { purchasedOn: "2024-04-31" },
      { purchasedOn: "2024-2-1" },
    ])
      expect(itemInputSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
    expect(itemInputSchema.parse({ ...valid, purchasedOn: "2024-02-29" }).purchasedOn).toBe(
      "2024-02-29",
    );
  });
  it("可选空文本归一化为空值，多选去重且不接受伪造owner", () => {
    const result = itemInputSchema.parse({ ...valid, brand: "　", seasons: ["spring", "spring"] });
    expect(result.brand).toBeNull();
    expect(result.seasons).toEqual(["spring"]);
    expect(itemInputSchema.safeParse({ ...valid, userId: "another-user" }).success).toBe(false);
  });
});
