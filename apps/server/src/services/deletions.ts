import { sql } from "drizzle-orm";
import { commitWardrobeChange, RevisionConflict } from "../db/commit";
import { HttpError } from "../http";
import { itemImpact } from "./clearances";
import { getOutfit } from "./outfit-read";

// 集合插入时在数据库内生成合法 UUID，避免受影响穿搭数量变成请求绑定参数上限。
const uuid = sql`lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))`;
export async function deleteItem(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
  cascade: boolean,
) {
  const impact = await itemImpact(db, userId, id);
  if (impact.revision !== expectedRevision) throw new RevisionConflict();
  if (!cascade && impact.outfits.length)
    throw new HttpError(409, "请先从关联穿搭中移除衣物，或选择联动删除。");
  const batchId = crypto.randomUUID();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`INSERT INTO deletion_batches(id,user_id,kind,created_at) SELECT ${batchId},${userId},${cascade ? "item_with_outfits" : "item_only"},${Date.now()} WHERE ${guard}`,
    sql`INSERT INTO item_deletions(id,user_id,batch_id,item_id) SELECT ${crypto.randomUUID()},${userId},${batchId},${id} WHERE ${guard}`,
    ...(cascade
      ? [
          sql`INSERT INTO outfit_deletions(id,user_id,batch_id,outfit_id) SELECT ${uuid},${userId},${batchId},oi.outfit_id FROM outfit_items oi WHERE oi.user_id=${userId} AND oi.item_id=${id} AND NOT EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=oi.user_id AND d.outfit_id=oi.outfit_id AND d.restored_at IS NULL) AND ${guard}`,
        ]
      : []),
  ]);
  return { batchId, revision };
}
export async function deleteOutfit(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
) {
  const outfit = await getOutfit(db, userId, id);
  if (!outfit) throw new HttpError(404, "穿搭不存在");
  if (outfit.revision !== expectedRevision) throw new RevisionConflict();
  const batchId = crypto.randomUUID();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`INSERT INTO deletion_batches(id,user_id,kind,created_at) SELECT ${batchId},${userId},'outfit_only',${Date.now()} WHERE ${guard}`,
    sql`INSERT INTO outfit_deletions(id,user_id,batch_id,outfit_id) SELECT ${crypto.randomUUID()},${userId},${batchId},${id} WHERE ${guard}`,
  ]);
  return { batchId, revision };
}
