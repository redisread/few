import { sql } from "drizzle-orm";
import type { Category } from "../../shared/garment-types";
import { inspectOutfit } from "../../shared/outfit-rules";
import { prepared } from "../db/commit";
import { HttpError } from "../http";
export async function assertTypeCapacity(
  db: D1Database,
  userId: string,
  itemId: string,
  typeId: string,
) {
  const type = await prepared(
    db,
    sql`SELECT category FROM garment_types WHERE id=${typeId}`,
  ).first<{ category: Category }>();
  if (!type) throw new HttpError(422, "衣物类型不存在");
  const members = await prepared(
    db,
    sql`SELECT oi.outfit_id AS outfitId,i.id,t.category FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id JOIN garment_types t ON t.id=i.type_id WHERE oi.user_id=${userId} AND oi.outfit_id IN(SELECT outfit_id FROM outfit_items WHERE user_id=${userId} AND item_id=${itemId})`,
  ).all<{ outfitId: string; id: string; category: Category }>();
  for (const outfitId of new Set(members.results.map((row) => row.outfitId))) {
    const items = members.results
      .filter((row) => row.outfitId === outfitId)
      .map((row) => ({ ...row, category: row.id === itemId ? type.category : row.category }));
    if (inspectOutfit(items).conflicts.length)
      throw new HttpError(409, "类型变更会超过关联穿搭的部位数量，请先调整关联穿搭。");
  }
}
