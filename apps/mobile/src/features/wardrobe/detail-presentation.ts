import { garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { ItemDetail } from "@palette/api/item-contracts";

type Attributes = Pick<
  ItemDetail,
  "typeId" | "colorName" | "brand" | "seasons" | "purchasedOn" | "priceFen"
>;

export function itemAttributes(item: Attributes) {
  return [
    { label: "类型", value: garmentTypes.find((type) => type.id === item.typeId)?.name },
    { label: "颜色", value: item.colorName },
    { label: "季节", value: item.seasons.map((season) => seasonLabels[season]).join(" · ") },
    { label: "品牌", value: item.brand },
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
