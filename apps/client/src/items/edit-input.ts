import type { GarmentTypeId } from "@palette/api/garment-types";
import type { ItemDetail } from "@palette/api/item-contracts";
import { type ItemInput, itemInputSchema } from "@palette/api/item-input";

export type ItemEditFields = {
  name: string;
  typeId: GarmentTypeId | null;
  colorName: string;
  colorHex: string;
  brand: string;
  purchasedOn: string;
  price: string;
  notes: string;
  seasons: ItemInput["seasons"];
  sceneIds: string[];
};

export type ItemField = keyof ItemEditFields;
export type ItemFieldErrors = Partial<Record<ItemField, string>>;

export function emptyItemFields(): ItemEditFields {
  return {
    name: "",
    typeId: null,
    colorName: "",
    colorHex: "",
    brand: "",
    purchasedOn: "",
    price: "",
    notes: "",
    seasons: [],
    sceneIds: [],
  };
}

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

function priceValue(price: string) {
  const amount = price.trim();
  if (!amount) return { value: null, error: undefined };
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || amount.length > 17) {
    return { value: null, error: "购买价格请填写非负金额，最多两位小数。" };
  }
  const [whole = "", cents = ""] = amount.split(".");
  const value = Number(BigInt(whole) * 100n + BigInt(cents.padEnd(2, "0")));
  return Number.isSafeInteger(value)
    ? { value, error: undefined }
    : { value: null, error: "购买价格超出可填写范围。" };
}

export function itemFieldErrors(fields: ItemEditFields): ItemFieldErrors {
  const errors: ItemFieldErrors = {};
  if (!fields.name.trim()) errors.name = "请填写衣物名称";
  if (!fields.typeId) errors.typeId = "请选择衣物类型";

  const price = priceValue(fields.price);
  if (price.error) errors.price = price.error;

  const date = fields.purchasedOn.trim();
  if (date && !itemInputSchema.shape.purchasedOn.safeParse(date).success) {
    errors.purchasedOn = "购入日期无效，请重新选择。";
  }

  const hex = fields.colorHex.trim();
  if (hex && !itemInputSchema.shape.colorHex.safeParse(hex).success) {
    errors.colorHex = "颜色代码请填写六位十六进制值（#RRGGBB）。";
  }

  const { price: _price, purchasedOn: _purchasedOn, colorHex: _colorHex, ...item } = fields;
  const parsed = itemInputSchema.safeParse({
    ...item,
    imageIds: [],
    colorHex: hex || null,
    priceFen: price.value,
    purchasedOn: date || null,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && field in fields && !(field in errors)) {
        errors[field as ItemField] = issue.message;
      }
    }
  }
  return errors;
}

export function parseItemFields(fields: ItemEditFields, imageIds: string[]) {
  const errors = itemFieldErrors(fields);
  const firstError = Object.values(errors)[0];
  if (firstError) return { error: firstError };

  const { price, purchasedOn, colorHex, ...item } = fields;
  const amount = priceValue(price);
  const date = purchasedOn.trim();
  const hex = colorHex.trim();
  const parsed = itemInputSchema.safeParse({
    ...item,
    imageIds,
    colorHex: hex || null,
    priceFen: amount.value,
    purchasedOn: date || null,
  });
  return parsed.success
    ? { item: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? "请检查衣物资料。" };
}

export function canAdvanceAfterSceneCreation(itemRevision: number, before: number, after: number) {
  return itemRevision === before && after === before + 1;
}
