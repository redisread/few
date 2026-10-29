export const categories = ["top", "bottom", "onepiece", "shoes", "underwear", "accessory"] as const;
export type Category = (typeof categories)[number];
export const categoryLabels: Record<Category, string> = {
  top: "上装",
  bottom: "下装",
  onepiece: "连体",
  shoes: "鞋履",
  underwear: "内衣袜类",
  accessory: "配饰",
};
export const garmentTypes = [
  { id: "top_tshirt", category: "top", name: "T-shirt" },
  { id: "top_shirt", category: "top", name: "衬衫" },
  { id: "top_sweatshirt", category: "top", name: "卫衣" },
  { id: "top_sweater", category: "top", name: "毛衣" },
  { id: "top_outerwear", category: "top", name: "外套" },
  { id: "top_other", category: "top", name: "其他" },
  { id: "bottom_trousers", category: "bottom", name: "长裤" },
  { id: "bottom_shorts", category: "bottom", name: "短裤" },
  { id: "bottom_skirt", category: "bottom", name: "半身裙" },
  { id: "bottom_other", category: "bottom", name: "其他" },
  { id: "onepiece_dress", category: "onepiece", name: "连衣裙" },
  { id: "onepiece_jumpsuit", category: "onepiece", name: "连体裤" },
  { id: "onepiece_other", category: "onepiece", name: "其他" },
  { id: "shoes_sneakers", category: "shoes", name: "运动鞋" },
  { id: "shoes_casual", category: "shoes", name: "休闲鞋" },
  { id: "shoes_boots", category: "shoes", name: "靴子" },
  { id: "shoes_sandals", category: "shoes", name: "凉鞋" },
  { id: "shoes_other", category: "shoes", name: "其他" },
  { id: "underwear_underpants", category: "underwear", name: "内裤" },
  { id: "underwear_underwear", category: "underwear", name: "内衣" },
  { id: "underwear_socks", category: "underwear", name: "袜子" },
  { id: "underwear_other", category: "underwear", name: "其他" },
  { id: "accessory_bag", category: "accessory", name: "包" },
  { id: "accessory_hat", category: "accessory", name: "帽子" },
  { id: "accessory_scarf", category: "accessory", name: "围巾" },
  { id: "accessory_belt", category: "accessory", name: "腰带" },
  { id: "accessory_jewelry", category: "accessory", name: "首饰" },
  { id: "accessory_other", category: "accessory", name: "其他" },
] as const satisfies readonly { id: string; category: Category; name: string }[];
export type GarmentTypeId = (typeof garmentTypes)[number]["id"];
export const seasons = ["spring", "summer", "autumn", "winter"] as const;
export const seasonLabels = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
