import type { NamedEntity, RestoreResult } from "@palette/api/lifecycle";
import { sql } from "drizzle-orm";
import { commitWardrobeChange, prepared, RevisionConflict } from "../db/commit";
import { HttpError } from "../http";

type Target = { kind: "batch" | "item" | "outfit"; id: string };
async function planRestoration(db: D1Database, userId: string, target: Target) {
  const itemScope =
    target.kind === "batch"
      ? sql`d.batch_id=${target.id}`
      : target.kind === "item"
        ? sql`d.item_id=${target.id}`
        : sql`0`;
  const outfitScope =
    target.kind === "batch"
      ? sql`d.batch_id=${target.id}`
      : target.kind === "outfit"
        ? sql`d.outfit_id=${target.id}`
        : sql`0`;
  const itemCandidates = sql`SELECT d.item_id FROM item_deletions d WHERE d.user_id=${userId} AND d.restored_at IS NULL AND ${itemScope}`;
  const outfitCandidates = sql`SELECT d.outfit_id FROM outfit_deletions d WHERE d.user_id=${userId} AND d.restored_at IS NULL AND ${outfitScope}`;
  const existence =
    target.kind === "batch"
      ? sql`SELECT id FROM deletion_batches WHERE user_id=${userId} AND id=${target.id}`
      : target.kind === "item"
        ? sql`SELECT id FROM item_deletions d WHERE d.user_id=${userId} AND ${itemScope} AND d.restored_at IS NULL`
        : sql`SELECT id FROM outfit_deletions d WHERE d.user_id=${userId} AND ${outfitScope} AND d.restored_at IS NULL`;
  const [exists, items, outfits, dependencies, version] = await db.batch<Record<string, unknown>>([
    prepared(db, existence),
    prepared(
      db,
      sql`SELECT id,name FROM items WHERE user_id=${userId} AND id IN (${itemCandidates}) ORDER BY id`,
    ),
    prepared(
      db,
      sql`SELECT id,name FROM outfits WHERE user_id=${userId} AND id IN (${outfitCandidates}) ORDER BY id`,
    ),
    prepared(
      db,
      sql`SELECT oi.outfit_id AS outfitId,i.id,i.name FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id WHERE oi.user_id=${userId} AND oi.outfit_id IN (${outfitCandidates}) AND EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=oi.user_id AND d.item_id=oi.item_id AND d.restored_at IS NULL) ORDER BY oi.outfit_id,i.id`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
  ]);
  if (!exists || !items || !outfits || !dependencies || !version) throw new Error("恢复快照不完整");
  if (!exists.results.length) throw new HttpError(404, "回收站记录不存在");
  const revision = version.results[0]?.revision;
  if (typeof revision !== "number") throw new Error("恢复版本不存在");
  const restoredItems = items.results as NamedEntity[];
  const itemIds = new Set(restoredItems.map((item) => item.id));
  const blocked = new Map<string, NamedEntity[]>();
  for (const dependency of dependencies.results as (NamedEntity & { outfitId: string })[]) {
    if (itemIds.has(dependency.id)) continue;
    const list = blocked.get(dependency.outfitId) ?? [];
    list.push({ id: dependency.id, name: dependency.name });
    blocked.set(dependency.outfitId, list);
  }
  const restoredOutfits: NamedEntity[] = [];
  const blockedOutfits: RestoreResult["blockedOutfits"] = [];
  for (const outfit of outfits.results as NamedEntity[]) {
    const dependencies = blocked.get(outfit.id);
    if (dependencies) blockedOutfits.push({ ...outfit, dependencies });
    else restoredOutfits.push(outfit);
  }
  return {
    result: { revision, restoredItems, restoredOutfits, blockedOutfits },
    itemScope,
    outfitScope,
    itemCandidates,
  };
}
export async function previewRestoration(
  db: D1Database,
  userId: string,
  target: Target,
): Promise<RestoreResult> {
  return (await planRestoration(db, userId, target)).result;
}
export async function restoreDeleted(
  db: D1Database,
  userId: string,
  target: Target,
  expectedRevision: number,
): Promise<RestoreResult> {
  const { result, itemScope, outfitScope, itemCandidates } = await planRestoration(
    db,
    userId,
    target,
  );
  if (result.revision !== expectedRevision) throw new RevisionConflict();
  if (!result.restoredItems.length && !result.restoredOutfits.length) return result;
  const now = Date.now();
  // 先结束本次衣物删除，再用数据库里的实际剩余依赖决定穿搭恢复。
  const eligibleOutfits = sql`SELECT d.outfit_id FROM outfit_deletions d WHERE d.user_id=${userId} AND d.restored_at IS NULL AND ${outfitScope} AND NOT EXISTS(SELECT 1 FROM outfit_items oi JOIN item_deletions di ON di.user_id=oi.user_id AND di.item_id=oi.item_id AND di.restored_at IS NULL WHERE oi.user_id=d.user_id AND oi.outfit_id=d.outfit_id)`;
  result.revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`UPDATE item_clearances SET restored_at=MAX(created_at,${now}),restore_source='trash_restore' WHERE user_id=${userId} AND restored_at IS NULL AND item_id IN (${itemCandidates}) AND ${guard}`,
    sql`UPDATE items SET updated_at=${now} WHERE user_id=${userId} AND id IN (${itemCandidates}) AND ${guard}`,
    sql`UPDATE item_deletions AS d SET restored_at=${now} WHERE d.user_id=${userId} AND d.restored_at IS NULL AND ${itemScope} AND ${guard}`,
    sql`UPDATE outfits SET updated_at=${now} WHERE user_id=${userId} AND id IN (${eligibleOutfits}) AND ${guard}`,
    sql`UPDATE outfit_deletions SET restored_at=${now} WHERE user_id=${userId} AND restored_at IS NULL AND outfit_id IN (${eligibleOutfits}) AND ${guard}`,
  ]);
  return result;
}
