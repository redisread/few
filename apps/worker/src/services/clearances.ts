import type { Category } from "@palette/api/garment-types";
import type {
  ClearanceEvent,
  ClearanceInput,
  ItemImpact,
  NamedEntity,
} from "@palette/api/lifecycle";
import { inspectOutfit, missingPartsText } from "@palette/domain/outfit-rules";
import { sql } from "drizzle-orm";
import { commitWardrobeChange, prepared, RevisionConflict } from "../db/commit";
import { HttpError } from "../http";
export async function itemImpact(db: D1Database, userId: string, id: string): Promise<ItemImpact> {
  const [items, outfits, clearances, versions, members] = await db.batch<Record<string, unknown>>([
    prepared(
      db,
      sql`SELECT i.id,i.name FROM items i WHERE i.user_id=${userId} AND i.id=${id} AND NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL)`,
    ),
    prepared(
      db,
      sql`SELECT o.id,o.name FROM outfit_items oi JOIN outfits o ON o.user_id=oi.user_id AND o.id=oi.outfit_id WHERE oi.user_id=${userId} AND oi.item_id=${id} AND NOT EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=o.user_id AND d.outfit_id=o.id AND d.restored_at IS NULL) ORDER BY o.name,o.id`,
    ),
    prepared(
      db,
      sql`SELECT id,cleared_on AS clearedOn,disposition,reason,created_at AS createdAt,restored_at AS restoredAt,restore_source AS restoreSource FROM item_clearances WHERE user_id=${userId} AND item_id=${id} AND restored_at IS NULL`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
    prepared(
      db,
      sql`SELECT oi.outfit_id AS outfitId,i.id,i.name,t.category,EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL) AS cleared FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id JOIN garment_types t ON t.id=i.type_id WHERE oi.user_id=${userId} AND oi.outfit_id IN (SELECT rel.outfit_id FROM outfit_items rel WHERE rel.user_id=${userId} AND rel.item_id=${id})`,
    ),
  ]);
  const item = items?.results[0] as NamedEntity | undefined;
  if (!item) throw new HttpError(404, "衣物不存在");
  const revision = versions?.results[0]?.revision;
  if (!outfits || !clearances || !members || typeof revision !== "number")
    throw new Error("影响预览快照不完整");
  return {
    item: { id: item.id, name: item.name },
    outfits: (outfits.results as NamedEntity[]).map((outfit) => {
      const items = (
        members.results as {
          outfitId: string;
          id: string;
          name: string;
          category: Category;
          cleared: number;
        }[]
      )
        .filter((item) => item.outfitId === outfit.id)
        .map((item) => ({ ...item, cleared: Boolean(item.cleared) }));
      const inspection = inspectOutfit(items);
      return {
        ...outfit,
        status: inspection.status,
        summary:
          inspection.status === "draft"
            ? missingPartsText(inspection.missingGroups)
            : inspection.status === "invalid"
              ? `已清理：${items
                  .filter((item) => item.cleared)
                  .map((item) => item.name)
                  .join("、")}`
              : "组合完整",
      };
    }),
    clearance: (clearances.results[0] as ClearanceEvent | undefined) ?? null,
    revision,
  };
}
export async function clearItem(db: D1Database, userId: string, id: string, input: ClearanceInput) {
  const impact = await itemImpact(db, userId, id);
  if (impact.revision !== input.revision) throw new RevisionConflict();
  if (impact.clearance) throw new HttpError(409, "这件衣物已经清理");
  const now = Date.now();
  const revision = await commitWardrobeChange(db, userId, input.revision, (guard) => [
    sql`INSERT INTO item_clearances(id,user_id,item_id,cleared_on,disposition,reason,created_at) SELECT ${crypto.randomUUID()},${userId},${id},${input.clearedOn},${input.disposition},${input.reason},${now} WHERE ${guard}`,
    sql`UPDATE items SET updated_at=${now} WHERE user_id=${userId} AND id=${id} AND ${guard}`,
  ]);
  return { revision };
}
export async function restoreClearance(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
) {
  const impact = await itemImpact(db, userId, id);
  if (impact.revision !== expectedRevision) throw new RevisionConflict();
  if (!impact.clearance) throw new HttpError(409, "这件衣物当前在用");
  const now = Date.now();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`UPDATE item_clearances SET restored_at=MAX(created_at,${now}),restore_source='clearance_restore' WHERE user_id=${userId} AND id=${impact.clearance?.id} AND restored_at IS NULL AND ${guard}`,
    sql`UPDATE items SET updated_at=${now} WHERE user_id=${userId} AND id=${id} AND ${guard}`,
  ]);
  return { revision };
}
