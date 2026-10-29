import { user } from "@palette/db/schema/auth";
import { items } from "@palette/db/schema/items";
import { outfits } from "@palette/db/schema/outfits";
import { desc, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
export const itemClearances = sqliteTable(
  "item_clearances",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    itemId: text("item_id").notNull(),
    clearedOn: text("cleared_on").notNull(),
    disposition: text("disposition", { enum: ["sold", "donated", "discarded", "other"] }).notNull(),
    reason: text("reason"),
    createdAt: integer("created_at").notNull(),
    restoredAt: integer("restored_at"),
    restoreSource: text("restore_source", { enum: ["clearance_restore", "trash_restore"] }),
  },
  (t) => [
    unique("clearance_owner_id").on(t.userId, t.id),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    uniqueIndex("clearance_open").on(t.userId, t.itemId).where(sql`${t.restoredAt} IS NULL`),
    index("clearance_history").on(t.userId, t.itemId, desc(t.createdAt), t.id),
    index("clearance_current_date")
      .on(t.userId, t.clearedOn, t.itemId)
      .where(sql`${t.restoredAt} IS NULL`),
    check("clearance_disposition", sql`${t.disposition} IN ('sold','donated','discarded','other')`),
    check(
      "clearance_restore",
      sql`(${t.restoredAt} IS NULL AND ${t.restoreSource} IS NULL) OR (${t.restoredAt} IS NOT NULL AND ${t.restoreSource} IS NOT NULL AND ${t.restoredAt}>=${t.createdAt} AND ${t.restoreSource} IN ('clearance_restore','trash_restore'))`,
    ),
  ],
);
export const deletionBatches = sqliteTable(
  "deletion_batches",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: ["item_only", "item_with_outfits", "outfit_only"] }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    unique("batch_owner_id").on(t.userId, t.id),
    index("batch_history").on(t.userId, desc(t.createdAt), t.id),
    check("batch_kind", sql`${t.kind} IN ('item_only','item_with_outfits','outfit_only')`),
  ],
);
export const itemDeletions = sqliteTable(
  "item_deletions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    batchId: text("batch_id").notNull(),
    itemId: text("item_id").notNull(),
    restoredAt: integer("restored_at"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [items.userId, items.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.batchId],
      foreignColumns: [deletionBatches.userId, deletionBatches.id],
    }).onDelete("restrict"),
    unique("item_deletion_member").on(t.userId, t.batchId, t.itemId),
    uniqueIndex("item_deletion_open").on(t.userId, t.itemId).where(sql`${t.restoredAt} IS NULL`),
    index("item_deletion_batch").on(t.userId, t.batchId).where(sql`${t.restoredAt} IS NULL`),
  ],
);
export const outfitDeletions = sqliteTable(
  "outfit_deletions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    batchId: text("batch_id").notNull(),
    outfitId: text("outfit_id").notNull(),
    restoredAt: integer("restored_at"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId, t.outfitId],
      foreignColumns: [outfits.userId, outfits.id],
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.userId, t.batchId],
      foreignColumns: [deletionBatches.userId, deletionBatches.id],
    }).onDelete("restrict"),
    unique("outfit_deletion_member").on(t.userId, t.batchId, t.outfitId),
    uniqueIndex("outfit_deletion_open")
      .on(t.userId, t.outfitId)
      .where(sql`${t.restoredAt} IS NULL`),
    index("outfit_deletion_batch").on(t.userId, t.batchId).where(sql`${t.restoredAt} IS NULL`),
  ],
);
