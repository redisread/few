import { categories, seasons } from "@palette/api/garment-types";
import { user } from "@palette/db/schema/auth";
import { desc, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

export const garmentTypes = sqliteTable(
  "garment_types",
  {
    id: text("id").primaryKey(),
    category: text("category", { enum: categories }).notNull(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [
    check(
      "garment_category",
      sql`${t.category} IN ('top','bottom','onepiece','shoes','underwear','accessory')`,
    ),
    check("garment_sort", sql`${t.sortOrder} >= 0`),
  ],
);
export const scenes = sqliteTable(
  "scenes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    sortOrder: integer("sort_order").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    unique("scenes_owner_id").on(t.userId, t.id),
    unique("scenes_owner_name").on(t.userId, t.normalizedName),
    check("scene_sort", sql`${t.sortOrder} >= 0`),
  ],
);
export const items = sqliteTable(
  "items",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    typeId: text("type_id")
      .notNull()
      .references(() => garmentTypes.id, { onDelete: "restrict" }),
    colorName: text("color_name"),
    colorHex: text("color_hex"),
    brand: text("brand"),
    purchasedOn: text("purchased_on"),
    priceFen: integer("price_fen"),
    notes: text("notes"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    unique("items_owner_id").on(t.userId, t.id),
    index("items_owner_updated").on(t.userId, desc(t.updatedAt), t.id),
    index("items_owner_type").on(t.userId, t.typeId),
    check(
      "items_price",
      sql`${t.priceFen} IS NULL OR (${t.priceFen} >= 0 AND typeof(${t.priceFen}) = 'integer')`,
    ),
    check("items_name", sql`length(trim(${t.name})) > 0`),
  ],
);
export const itemSeasons = sqliteTable(
  "item_seasons",
  {
    userId: text("user_id").notNull(),
    itemId: text("item_id").notNull(),
    season: text("season", { enum: seasons }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.itemId, t.season] }),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    index("item_seasons_filter").on(t.userId, t.season, t.itemId),
    check("item_season", sql`${t.season} IN ('spring','summer','autumn','winter')`),
  ],
);
export const itemScenes = sqliteTable(
  "item_scenes",
  {
    userId: text("user_id").notNull(),
    itemId: text("item_id").notNull(),
    sceneId: text("scene_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.itemId, t.sceneId] }),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.sceneId],
      foreignColumns: [scenes.userId, scenes.id],
    }).onDelete("restrict"),
    index("item_scenes_filter").on(t.userId, t.sceneId, t.itemId),
  ],
);
