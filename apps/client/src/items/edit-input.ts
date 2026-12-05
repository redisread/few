import type { ItemDetail } from "@palette/api/item-contracts";
import { type ItemInput, itemInputSchema } from "@palette/api/item-input";

export type ItemEditFields = {
  name: string;
  typeId: ItemInput["typeId"];
  colorName: string;
  colorHex: string;
  brand: string;
  purchasedOn: string;
  price: string;
  notes: string;
  seasons: ItemInput["seasons"];
  sceneIds: string[];
};

export function itemFields(item: ItemDetail): ItemEditFields {
  const price = item.priceFen === null ? null : BigInt(item.priceFen);
  return {
    name: item.name,
    typeId: item.typeId,
    colorName: item.colorName ?? "",
    colorHex: item.colorHex ?? "",
    brand: item.brand ?? "",
    purchasedOn: item.purchasedOn ?? "",
    price: price === null ? "" : `${price / 100n}.${String(price % 100n).padStart(2, "0")}`,
    notes: item.notes ?? "",
    seasons: item.seasons,
    sceneIds: item.sceneIds,
  };
}

export function parseItemFields(fields: ItemEditFields, imageIds: string[]) {
  const { price, purchasedOn, colorHex, ...item } = fields;
  const amount = price.trim();
  let priceFen: number | null = null;
  if (amount) {
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || amount.length > 17) {
      return { error: "购买价格请填写非负金额，最多两位小数。" };
    }
    const [whole = "", cents = ""] = amount.split(".");
    priceFen = Number(BigInt(whole) * 100n + BigInt(cents.padEnd(2, "0")));
    if (!Number.isSafeInteger(priceFen)) return { error: "购买价格超出可填写范围。" };
  }
  const date = purchasedOn.trim();
  if (date && !itemInputSchema.shape.purchasedOn.safeParse(date).success) {
    return { error: "购入日期请填写有效日期（YYYY-MM-DD）。" };
  }
  const hex = colorHex.trim();
  if (hex && !itemInputSchema.shape.colorHex.safeParse(hex).success) {
    return { error: "颜色代码请填写六位十六进制值（#RRGGBB）。" };
  }
  const parsed = itemInputSchema.safeParse({
    ...item,
    imageIds,
    colorHex: hex || null,
    priceFen,
    purchasedOn: date || null,
  });
  return parsed.success
    ? { item: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? "请检查衣物资料。" };
}

export function canAdvanceAfterSceneCreation(itemRevision: number, before: number, after: number) {
  return itemRevision === before && after === before + 1;
}
