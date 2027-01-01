import type { Category, GarmentTypeId } from "./garment-types";

export type GarmentIconKind =
  | "tshirt"
  | "shirt"
  | "hoodie"
  | "sweater"
  | "jacket"
  | "trousers"
  | "shorts"
  | "skirt"
  | "dress"
  | "jumpsuit"
  | "sneakers"
  | "casual-shoe"
  | "boots"
  | "sandals"
  | "underpants"
  | "underwear"
  | "socks"
  | "bag"
  | "hat"
  | "scarf"
  | "belt"
  | "jewelry"
  | "hanger";

export type GarmentIconPath = {
  d: string;
  tone: "line" | "accent";
};

const line = (d: string): GarmentIconPath => ({ d, tone: "line" });
const accent = (d: string): GarmentIconPath => ({ d, tone: "accent" });

/** Semantic category icon assignment shared by Web and native/mobile pickers. */
export const categoryIconKinds = {
  top: "tshirt",
  bottom: "trousers",
  onepiece: "dress",
  shoes: "sneakers",
  underwear: "socks",
  accessory: "bag",
} as const satisfies Record<Category, GarmentIconKind>;

/** Every server-supported garment type has a deliberately chosen icon. */
export const garmentIconKinds = {
  top_tshirt: "tshirt",
  top_shirt: "shirt",
  top_sweatshirt: "hoodie",
  top_sweater: "sweater",
  top_outerwear: "jacket",
  top_other: "hanger",
  bottom_trousers: "trousers",
  bottom_shorts: "shorts",
  bottom_skirt: "skirt",
  bottom_other: "hanger",
  onepiece_dress: "dress",
  onepiece_jumpsuit: "jumpsuit",
  onepiece_other: "hanger",
  shoes_sneakers: "sneakers",
  shoes_casual: "casual-shoe",
  shoes_boots: "boots",
  shoes_sandals: "sandals",
  shoes_other: "hanger",
  underwear_underpants: "underpants",
  underwear_underwear: "underwear",
  underwear_socks: "socks",
  underwear_other: "hanger",
  accessory_bag: "bag",
  accessory_hat: "hat",
  accessory_scarf: "scarf",
  accessory_belt: "belt",
  accessory_jewelry: "jewelry",
  accessory_other: "hanger",
} as const satisfies Record<GarmentTypeId, GarmentIconKind>;

/**
 * Small paper-and-ink paths. The first tone is the outline and the accent tone
 * is a restrained fill or detail that can follow the active theme color.
 */
export const garmentIconPaths = {
  tshirt: [
    line("M4 7 8 4h8l4 3-2.3 4-2.2-1.2V21H8V9.8L5.7 11 4 7Z"),
    accent("M9 4c.2 2 1.1 3 3 3s2.8-1 3-3"),
    line("M9 14h6"),
  ],
  shirt: [
    line("m6 5 3-1 3 3 3-3 3 1 2 5-3 2v9H7v-9L4 10l2-5Z"),
    accent("M9 4v4h6V4"),
    line("M12 8v12M10 11h1M14 11h1"),
  ],
  hoodie: [
    line("M8 5 5 7l-2 4 3 2 1.5-2V21h9V11l1.5 2 3-2-2-4-3-2"),
    accent("M9 5c0 2 1.2 3 3 3s3-1 3-3"),
    line("M9 15h6v3H9z"),
  ],
  sweater: [
    line("M8 5 5 7l-2 5 3 1 1-2v10h10V11l1 2 3-1-2-5-3-2"),
    accent("M9 5h6l-1 3h-4L9 5Z"),
    line("M8 17h8"),
  ],
  jacket: [
    line("m8 4 4 3 4-3 3 3 1 14H4L5 7l3-3Z"),
    accent("M8 4v17M16 4v17M9 8h2M13 8h2"),
    line("M6 14h2M16 14h2"),
  ],
  trousers: [
    line("M6 4h12l1 7-3 10h-4l-1-8-1 8H6L5 11l1-7Z"),
    accent("M6 7h12v3H6z"),
    line("M12 10v3"),
  ],
  shorts: [line("M6 4h12l1 9-4 3-3-3-3 3-4-3 1-9Z"), accent("M7 7h10v3H7z"), line("M12 10v3")],
  skirt: [line("M8 4h8l1 6 3 10H4l3-10 1-6Z"), accent("M8 7h8l1 5H7l1-5Z"), line("M12 4v3")],
  dress: [
    line(
      "M8.5 3.5V6.5L7 7.5 9 11.5 4.5 19.5c2.5 1 12.5 1 15 0L15 11.5l2-4-1.5-1V3.5M8.5 5.5c1.5 2 5.5 2 7 0",
    ),
    accent("M9 10.5h6v2H9z"),
  ],
  jumpsuit: [
    line("M8 4h8l1 6-2 11h-3l-1-7-1 7h-3L5 10l1-6h2Z"),
    accent("M9 4h6v5H9z"),
    line("M12 9v5"),
  ],
  sneakers: [
    line("M4 10h5l2 5 8 2c1 .2 1.5 1 1.5 2V20H4a2 2 0 0 1-2-2v-2l3-1-2-2c-.5-.8 0-3 1-3Z"),
    accent("M4 10h5l2 5H7l-3-2Z"),
    line("M10 11h3M10 13h3M11 15h3M4 18h17"),
  ],
  "casual-shoe": [
    line("M4 7h5l2 6 8 2c1 .2 1.5 1 1.5 2V20H4v-4l3-2-3-2V7Z"),
    accent("M9 8 7 14h7"),
    line("M12 16h8"),
  ],
  boots: [line("M7 4h6v9l3 2 4 1v4H4v-4l4-2-1-10Z"), accent("M7 4h6v3H7z"), line("M8 11h5")],
  sandals: [
    line("M6 4h4l2 8 2-8h4l-2 11c-.3 2-1.4 3-3 3H7c-2 0-3-1.2-3-3l2-11Z"),
    accent("M6 8h12M5 13h14"),
    line("M7 18h10"),
  ],
  underpants: [line("M5 5h14l-1 9-4 3-2-3-2 3-4-3-1-9Z"), accent("M6 6h12v3H6z"), line("M12 9v5")],
  underwear: [line("M6 4h12l-1 8-2 8H9l-2-8-1-8Z"), accent("M7 5h10v4H7z"), line("M12 9v5")],
  socks: [
    line("M7 3.5h6v9l4.8 1.9a3 3 0 0 1-1.3 5.6H10.5A3.5 3.5 0 0 1 7 16.5v-13Z"),
    accent("M7 3.5h6v3H7z"),
    line("M7 8.5h6M15.5 13.8a3.2 3.2 0 0 0 1 5.2"),
  ],
  bag: [line("M5 9h14l1 11H4L5 9Z"), accent("M8 9V7a4 4 0 0 1 8 0v2"), line("M10 13h4")],
  hat: [
    line("M7 11c0-4 2-7 5-7s5 3 5 7H7Z"),
    accent("M5 11h14c1 0 2 1 2 2H3c0-1 1-2 2-2Z"),
    line("M8 9h8"),
  ],
  scarf: [line("M8 4h5v10c0 2-1 3-3 3H7v-3h3V4"), accent("M13 9h4v11h-4z"), line("M8 7h5M13 13h4")],
  belt: [line("M3 9h18v6H3z"), accent("M10 9h4v6h-4z"), line("M5 12h3M16 12h3")],
  jewelry: [line("M5 6h14l-7 15L5 6Z"), accent("M5 6h14l-7 5L5 6Z"), line("M8 4h8")],
  hanger: [line("M12 5a2 2 0 1 0-2-2"), accent("M10 5 3 11h18l-7-6"), line("M3 11v2h18v-2")],
} as const satisfies Record<GarmentIconKind, readonly GarmentIconPath[]>;
