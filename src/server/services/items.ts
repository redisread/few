import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { ItemInput } from "../../shared/item-input";
import { commitWardrobeChange, prepared } from "../db/commit";
import { itemImages } from "../db/schema/assets";
import { itemScenes, itemSeasons, items } from "../db/schema/items";
import { HttpError } from "../http";

export async function createItem(
  db: D1Database,
  userId: string,
  expectedRevision: number,
  input: ItemInput,
) {
  if (input.sceneIds.length) {
    const matched = await prepared(
      db,
      sql`SELECT COUNT(*) AS count FROM scenes WHERE user_id=${userId} AND id IN (${sql.join(
        input.sceneIds.map((id) => sql`${id}`),
        sql`,`,
      )})`,
    ).first<{ count: number }>();
    if (matched?.count !== input.sceneIds.length)
      throw new HttpError(422, "所选场景不存在，请刷新场景列表。");
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`INSERT INTO items(id,user_id,name,type_id,color_name,color_hex,brand,purchased_on,price_fen,notes,created_at,updated_at)
      SELECT ${id},${userId},${input.name},${input.typeId},${input.colorName},${input.colorHex},${input.brand},${input.purchasedOn},${input.priceFen},${input.notes},${now},${now} WHERE ${guard}`,
    ...input.imageIds.map(
      (assetId, position) =>
        sql`INSERT INTO item_images(user_id,item_id,asset_id,position) SELECT ${userId},${id},${assetId},${position} WHERE ${guard}`,
    ),
    ...input.seasons.map(
      (season) =>
        sql`INSERT INTO item_seasons(user_id,item_id,season) SELECT ${userId},${id},${season} WHERE ${guard}`,
    ),
    ...input.sceneIds.map(
      (sceneId) =>
        sql`INSERT INTO item_scenes(user_id,item_id,scene_id) SELECT ${userId},${id},${sceneId} WHERE ${guard}`,
    ),
  ]);
  return { id, revision };
}

export async function getItem(db: D1Database, userId: string, id: string) {
  const orm = drizzle(db);
  // 单个 batch 读取同一数据库快照，避免主体与属性来自不同版本。
  const [entities, seasons, scenes, images] = await orm.batch([
    orm
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, id))),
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
  ]);
  const item = entities[0];
  if (!item) return null;
  return {
    ...item,
    imageIds: images.map((row) => row.assetId),
    seasons: seasons.map((row) => row.season),
    sceneIds: scenes.map((row) => row.sceneId),
  };
}
