import { user } from "@palette/db/schema/auth";
import { items } from "@palette/db/schema/items";
import { sql } from "drizzle-orm";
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

export const assets = sqliteTable(
  "assets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    objectKey: text("object_key").notNull().unique(),
    status: text("status", {
      enum: ["pending", "uploading", "ready", "deleting", "deleted"],
    }).notNull(),
    mimeType: text("mime_type"),
    byteSize: integer("byte_size"),
    width: integer("width"),
    height: integer("height"),
    uploadExpiresAt: integer("upload_expires_at").notNull(),
    uploadStartedAt: integer("upload_started_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    unique("assets_owner_id").on(t.userId, t.id),
    index("assets_gc").on(t.status, t.updatedAt, t.id),
    index("assets_owner_created").on(t.userId, t.createdAt, t.id),
    check("asset_status", sql`${t.status} IN ('pending','uploading','ready','deleting','deleted')`),
    check(
      "asset_ready_metadata",
      sql`${t.status} != 'ready' OR (${t.mimeType} IS NOT NULL AND ${t.mimeType} IN ('image/jpeg','image/png','image/webp') AND ${t.byteSize} IS NOT NULL AND ${t.byteSize}>0 AND ${t.width} IS NOT NULL AND ${t.width}>0 AND ${t.height} IS NOT NULL AND ${t.height}>0)`,
    ),
  ],
);
export const itemImages = sqliteTable(
  "item_images",
  {
    userId: text("user_id").notNull(),
    itemId: text("item_id").notNull(),
    assetId: text("asset_id").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.itemId, t.position] }),
    unique("item_images_asset").on(t.userId, t.itemId, t.assetId),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.assetId],
      foreignColumns: [assets.userId, assets.id],
    }).onDelete("restrict"),
    index("item_images_references").on(t.userId, t.assetId),
    check("item_images_position", sql`${t.position} BETWEEN 0 AND 4`),
  ],
);
