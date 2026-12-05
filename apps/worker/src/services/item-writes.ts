import type { ItemInput } from "@palette/api/item-input";
import { type SQL, sql } from "drizzle-orm";
import { prepared } from "../db/commit";
import { HttpError } from "../http";
export async function validateScenes(db: D1Database, userId: string, sceneIds: string[]) {
  if (!sceneIds.length) return;
  const matched = await prepared(
    db,
    sql`SELECT COUNT(*) AS count FROM scenes WHERE user_id=${userId} AND id IN (${sql.join(
      sceneIds.map((id) => sql`${id}`),
      sql`,`,
    )})`,
  ).first<{ count: number }>();
  if (matched?.count !== sceneIds.length)
    throw new HttpError(422, "所选场景不存在，请刷新场景列表。");
}
export function itemRelations(userId: string, id: string, input: ItemInput, guard: SQL) {
  return [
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
  ];
}
