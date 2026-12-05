import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { Scene } from "@palette/api/item-contracts";
import type { ItemEditFields } from "./edit-input.ts";

export const itemFieldLabels = {
  name: "衣物名称",
  typeId: "衣物类型",
  colorName: "颜色名称",
  colorHex: "颜色代码",
  brand: "品牌",
  purchasedOn: "购入日期",
  price: "购买价格（元）",
  notes: "备注",
  seasons: "季节",
  sceneIds: "场景",
} satisfies Record<keyof ItemEditFields, string>;

export type ItemField = keyof ItemEditFields;
export type ConflictChoice = "local" | "remote";
export type FieldChoices = Partial<Record<ItemField, ConflictChoice>>;
export const itemFieldKeys = Object.keys(itemFieldLabels) as ItemField[];

function sameValue(a: ItemEditFields[ItemField], b: ItemEditFields[ItemField]) {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((value) => b.some((other) => other === value))
    : a === b;
}

export function mergeItemFields(
  base: ItemEditFields,
  draft: ItemEditFields,
  latest: ItemEditFields,
  choices: FieldChoices = {},
) {
  const fields = { ...draft };
  const changes: { field: ItemField; conflict: boolean }[] = [];
  function review<K extends ItemField>(field: K) {
    if (sameValue(base[field], latest[field])) return;
    const conflict =
      !sameValue(base[field], draft[field]) && !sameValue(draft[field], latest[field]);
    changes.push({ field, conflict });
    if (!conflict || choices[field] === "remote") fields[field] = latest[field];
  }
  for (const field of itemFieldKeys) review(field);
  return { fields, changes };
}

export function itemFieldValue(fields: ItemEditFields, field: ItemField, scenes: Scene[]) {
  switch (field) {
    case "typeId":
      return garmentTypes.find(({ id }) => id === fields.typeId)?.name;
    case "seasons":
      return fields.seasons.map((season) => seasonLabels[season]).join("、");
    case "sceneIds": {
      const names = fields.sceneIds
        .map((id) => scenes.find((scene) => scene.id === id)?.name)
        .filter(Boolean);
      const missing = fields.sceneIds.length - names.length;
      if (missing) names.push(`${missing} 个场景名称暂不可用`);
      return names.join("、");
    }
    default:
      return fields[field];
  }
}
