import { sceneNameKey } from "@palette/api/item-contracts";
import { sql } from "drizzle-orm";
import { commitWardrobeChange, prepared } from "../db/commit";
import { HttpError } from "../http";

export async function createScene(
  db: D1Database,
  userId: string,
  expectedRevision: number,
  name: string,
) {
  const normalized = sceneNameKey(name);
  if (!normalized) throw new HttpError(422, "请填写场景名称");
  const existing = await prepared(
    db,
    sql`SELECT id FROM scenes WHERE user_id=${userId} AND normalized_name=${normalized}`,
  ).first();
  if (existing) throw new HttpError(409, "这个场景已存在");
  const id = crypto.randomUUID();
  let revision: number;
  try {
    revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
      sql`INSERT INTO scenes(id,user_id,name,normalized_name,sort_order,created_at)
      SELECT ${id},${userId},${name.trim()},${normalized},COALESCE((SELECT MAX(sort_order)+1 FROM scenes WHERE user_id=${userId}),0),${Date.now()} WHERE ${guard}`,
    ]);
  } catch (error) {
    if (error instanceof Error && error.message.includes("SCENE_LIMIT_100"))
      throw new HttpError(422, "每个账户最多100个场景，请使用已有场景。");
    throw error;
  }
  return { id, revision };
}
