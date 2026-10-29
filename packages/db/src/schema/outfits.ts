import { assets } from "@palette/db/schema/assets";
import { user } from "@palette/db/schema/auth";
import { items } from "@palette/db/schema/items";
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
export const outfits = sqliteTable(
  "outfits",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    isFavorite: integer("is_favorite", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    unique("outfits_owner_id").on(t.userId, t.id),
    index("outfits_updated").on(t.userId, desc(t.updatedAt), t.id),
    index("outfits_favorites").on(t.userId, t.isFavorite, desc(t.updatedAt), t.id),
    check("outfit_favorite", sql`${t.isFavorite} IN (0,1)`),
    check("outfit_name", sql`length(trim(${t.name}))>0`),
  ],
);
export const outfitItems = sqliteTable(
  "outfit_items",
  {
    userId: text("user_id").notNull(),
    outfitId: text("outfit_id").notNull(),
    itemId: text("item_id").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.outfitId, t.itemId] }),
    foreignKey({
      columns: [t.userId, t.outfitId],
      foreignColumns: [outfits.userId, outfits.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    index("outfit_items_reverse").on(t.userId, t.itemId, t.outfitId),
    check("outfit_item_order", sql`${t.sortOrder}>=0`),
  ],
);
export const outfitImages = sqliteTable(
  "outfit_images",
  {
    userId: text("user_id").notNull(),
    outfitId: text("outfit_id").notNull(),
    assetId: text("asset_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.outfitId] }),
    foreignKey({
      columns: [t.userId, t.outfitId],
      foreignColumns: [outfits.userId, outfits.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.assetId],
      foreignColumns: [assets.userId, assets.id],
    }).onDelete("restrict"),
    index("outfit_images_references").on(t.userId, t.assetId),
  ],
);
