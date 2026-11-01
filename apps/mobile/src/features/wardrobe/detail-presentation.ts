import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { ItemDetail } from "@palette/api/item-contracts";

type Attributes = Pick<
  ItemDetail,
  "colorHex" | "typeId" | "colorName" | "brand" | "seasons" | "purchasedOn" | "priceFen"
>;

export function itemAttributes(item: Attributes) {
  const colorName = item.colorName?.trim() || item.colorHex;
  const seasons = item.seasons.map((season) => seasonLabels[season]);
  const typeName = garmentTypes.find((type) => type.id === item.typeId)?.name;
  return [
    { label: "类型", value: typeName, tags: typeName ? [typeName] : [] },
    {
      label: "颜色",
      value: colorName,
      tags: colorName ? [colorName] : [],
      colorHex: item.colorHex ?? undefined,
    },
    { label: "季节", value: seasons.join(" · "), tags: seasons },
    { label: "品牌", value: item.brand, tags: item.brand ? [item.brand] : [] },
    { label: "购入日期", value: item.purchasedOn },
    {
      label: "购买价格",
      value: item.priceFen === null ? "未填写" : `¥${(item.priceFen / 100).toFixed(2)}`,
    },
  ].filter((field) => field.value?.trim());
}

// Two readable columns need at least 136 points each at the user's text scale.
export function detailColumns(width: number, fontScale: number) {
  return (width - 16) / fontScale >= 272 ? 2 : 1;
}
