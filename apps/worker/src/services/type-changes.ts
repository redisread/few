import { type Category, type GarmentTypeId, garmentTypes } from "@palette/api/garment-types";
import {
  type TypeChangePlan,
  type TypeResolution,
  typeResolutionsSchema,
} from "@palette/api/type-changes";
import { inspectOutfit } from "@palette/domain/outfit-rules";
import { type SQL, sql } from "drizzle-orm";
import { prepared } from "../db/commit";
import { HttpError } from "../http";
export async function previewTypeChange(
  db: D1Database,
  userId: string,
  itemId: string,
  typeId: GarmentTypeId,
): Promise<TypeChangePlan> {
  const type = garmentTypes.find((row) => row.id === typeId);
  if (!type) throw new HttpError(422, "衣物类型不存在");
  const affected = sql`SELECT outfit_id FROM outfit_items WHERE user_id=${userId} AND item_id=${itemId}`;
  const [item, outfits, members, version] = await db.batch<Record<string, unknown>>([
    prepared(
      db,
      sql`SELECT id FROM items i WHERE i.user_id=${userId} AND i.id=${itemId} AND NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL)`,
    ),
    prepared(
      db,
      sql`SELECT o.id,o.name,EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=o.user_id AND d.outfit_id=o.id AND d.restored_at IS NULL) AS deleted FROM outfits o WHERE o.user_id=${userId} AND o.id IN (${affected}) ORDER BY o.name,o.id`,
    ),
    prepared(
      db,
      sql`SELECT oi.outfit_id AS outfitId,i.id,i.name,t.category,EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL) AS cleared FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id JOIN garment_types t ON t.id=i.type_id WHERE oi.user_id=${userId} AND oi.outfit_id IN (${affected}) ORDER BY oi.outfit_id,oi.sort_order,i.id`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
  ]);
  if (!item?.results.length) throw new HttpError(404, "衣物不存在");
  const revision = version?.results[0]?.revision;
  if (!outfits || !members || typeof revision !== "number") throw new Error("类型预览快照不完整");
  const grouped = new Map<string, TypeChangePlan["outfits"][number]["items"]>();
  for (const row of members.results as {
    outfitId: string;
    id: string;
    name: string;
    category: Category;
    cleared: number;
  }[]) {
    const items = grouped.get(row.outfitId) ?? [];
    items.push({
      id: row.id,
      name: row.name,
      category: row.id === itemId ? type.category : row.category,
      cleared: !!row.cleared,
    });
    grouped.set(row.outfitId, items);
  }
  return {
    revision,
    itemId,
    typeId,
    outfits: (outfits.results as { id: string; name: string; deleted: number }[]).map((row) => {
      const items = grouped.get(row.id) ?? [];
      return { ...row, deleted: !!row.deleted, items, conflicts: inspectOutfit(items).conflicts };
    }),
  };
}
export function typeChangeWrites(
  userId: string,
  plan: TypeChangePlan,
  resolutions: TypeResolution[],
  guard: SQL,
): SQL[] {
  const parsed = typeResolutionsSchema.safeParse(resolutions);
  if (!parsed.success) throw new HttpError(422, "类型冲突处理内容无效");
  const conflicts = plan.outfits.filter((outfit) => outfit.conflicts.length);
  if (
    conflicts.length !== resolutions.length ||
    resolutions.some((row) => !conflicts.some((outfit) => outfit.id === row.outfitId))
  )
    throw new HttpError(409, "请解决全部穿搭的部位数量冲突后提交。");
  for (const outfit of conflicts) {
    const resolution = resolutions.find((row) => row.outfitId === outfit.id);
    if (!resolution) throw new HttpError(409, "类型冲突未解决");
    if (resolution.keepItemIds.some((id) => !outfit.items.some((item) => item.id === id)))
      throw new HttpError(422, "只能保留该穿搭原有单品");
    if (
      inspectOutfit(outfit.items.filter((item) => resolution.keepItemIds.includes(item.id)))
        .conflicts.length
    )
      throw new HttpError(422, "所选单品仍有部位数量冲突");
  }
  const data = JSON.stringify(resolutions);
  const affected = JSON.stringify(plan.outfits.map((outfit) => outfit.id));
  return [
    sql`DELETE FROM outfit_items WHERE user_id=${userId} AND EXISTS(SELECT 1 FROM json_each(${data}) r WHERE json_extract(r.value,'$.outfitId')=outfit_items.outfit_id AND NOT EXISTS(SELECT 1 FROM json_each(r.value,'$.keepItemIds') k WHERE k.value=outfit_items.item_id)) AND ${guard}`,
    sql`UPDATE outfits SET updated_at=${Date.now()} WHERE user_id=${userId} AND id IN(SELECT value FROM json_each(${affected})) AND ${guard}`,
  ];
}
