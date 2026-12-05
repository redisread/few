import type { ItemInput } from "@palette/api/item-input";
import { itemImages } from "@palette/db/schema/assets";
import { itemScenes, itemSeasons, items } from "@palette/db/schema/items";
import { wardrobeRevisions } from "@palette/db/schema/revision";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { commitWardrobeChange } from "../db/commit";
import { itemRelations, validateScenes } from "./item-writes";

export async function createItem(
  db: D1Database,
  userId: string,
  expectedRevision: number,
  input: ItemInput,
) {
  await validateScenes(db, userId, input.sceneIds);
  const id = crypto.randomUUID();
  const now = Date.now();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`INSERT INTO items(id,user_id,name,type_id,color_name,color_hex,brand,purchased_on,price_fen,notes,created_at,updated_at)
      SELECT ${id},${userId},${input.name},${input.typeId},${input.colorName},${input.colorHex},${input.brand},${input.purchasedOn},${input.priceFen},${input.notes},${now},${now} WHERE ${guard}`,
    ...itemRelations(userId, id, input, guard),
  ]);
  return { id, revision };
}

export async function getItem(db: D1Database, userId: string, id: string) {
  const orm = drizzle(db);
  // 单个 batch 读取同一数据库快照，避免主体与属性来自不同版本。
  const [entities, seasons, scenes, images, versions] = await orm.batch([
    orm
      .select({
        ...getTableColumns(items),
        cleared:
          sql`EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=${items.userId} AND c.item_id=${items.id} AND c.restored_at IS NULL)`.mapWith(
            Boolean,
          ),
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          eq(items.id, id),
          sql`NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=${items.userId} AND d.item_id=${items.id} AND d.restored_at IS NULL)`,
        ),
      ),
    orm
      .select({ season: itemSeasons.season })
      .from(itemSeasons)
      .where(and(eq(itemSeasons.userId, userId), eq(itemSeasons.itemId, id)))
      .orderBy(itemSeasons.season),
    orm
      .select({ sceneId: itemScenes.sceneId })
      .from(itemScenes)
      .where(and(eq(itemScenes.userId, userId), eq(itemScenes.itemId, id)))
      .orderBy(itemScenes.sceneId),
    orm
      .select({ assetId: itemImages.assetId })
      .from(itemImages)
      .where(and(eq(itemImages.userId, userId), eq(itemImages.itemId, id)))
      .orderBy(itemImages.position),
    orm
      .select({ revision: wardrobeRevisions.revision })
      .from(wardrobeRevisions)
      .where(eq(wardrobeRevisions.userId, userId)),
  ]);
  const item = entities[0];
  if (!item) return null;
  return {
    ...item,
    revision: versions[0]?.revision ?? 0,
    imageIds: images.map((row) => row.assetId),
    seasons: seasons.map((row) => row.season),
    sceneIds: scenes.map((row) => row.sceneId),
  };
}
