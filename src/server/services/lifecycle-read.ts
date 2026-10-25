import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import type {
  ClearanceEntry,
  ClearanceQuery,
  HistoryPage,
  TrashEntry,
  TrashQuery,
} from "../../shared/lifecycle";
import { prepared } from "../db/commit";
import { HttpError } from "../http";

export function cursorPredicate(cursor: string | undefined, time: SQL, id: SQL) {
  if (!cursor) return sql`1`;
  let value: unknown;
  try {
    value = JSON.parse(atob(cursor));
  } catch {
    throw new HttpError(422, "列表游标无效");
  }
  const parsed = z.tuple([z.number().int().nonnegative(), z.uuid()]).safeParse(value);
  if (!parsed.success) throw new HttpError(422, "列表游标无效");
  return sql`(${time}<${parsed.data[0]} OR (${time}=${parsed.data[0]} AND ${id}>${parsed.data[1]}))`;
}
async function page<T extends { createdAt: number }>(
  db: D1Database,
  userId: string,
  statement: SQL,
  limit: number,
  key: (row: T) => string,
): Promise<HistoryPage<T>> {
  const [rows, version] = await db.batch<Record<string, unknown>>([
    prepared(db, statement),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
  ]);
  if (!rows || !version) throw new Error("历史读取不完整");
  const found = rows.results as T[];
  const entries = found.slice(0, limit);
  const last = entries.at(-1);
  return {
    entries,
    revision: Number(version.results[0]?.revision ?? 0),
    nextCursor:
      found.length > limit && last ? btoa(JSON.stringify([last.createdAt, key(last)])) : null,
  };
}
export async function listClearances(db: D1Database, userId: string, query: ClearanceQuery) {
  return page<ClearanceEntry>(
    db,
    userId,
    sql`SELECT (SELECT category FROM garment_types WHERE id=i.type_id) AS category,i.type_id AS typeId,c.id,c.item_id AS itemId,i.name,c.cleared_on AS clearedOn,c.disposition,c.reason,c.created_at AS createdAt,c.restored_at AS restoredAt,c.restore_source AS restoreSource,(SELECT asset_id FROM item_images im WHERE im.user_id=i.user_id AND im.item_id=i.id AND im.position=0) AS imageId FROM item_clearances c JOIN items i ON i.user_id=c.user_id AND i.id=c.item_id WHERE c.user_id=${userId} AND ${query.scope === "current" ? sql`c.restored_at IS NULL` : sql`1`} AND ${query.itemId ? sql`c.item_id=${query.itemId}` : sql`1`} AND NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL) AND ${cursorPredicate(query.cursor, sql`c.created_at`, sql`c.id`)} ORDER BY c.created_at DESC,c.id ASC LIMIT ${query.limit + 1}`,
    query.limit,
    (row) => row.id,
  );
}
export async function listTrash(db: D1Database, userId: string, query: TrashQuery) {
  const item = query.kind === "item";
  const table = item ? sql`item_deletions` : sql`outfit_deletions`;
  const entity = item ? sql`items` : sql`outfits`;
  const entityId = item ? sql`d.item_id` : sql`d.outfit_id`;
  const image = item
    ? sql`(SELECT asset_id FROM item_images im WHERE im.user_id=e.user_id AND im.item_id=e.id AND im.position=0)`
    : sql`(SELECT asset_id FROM outfit_images im WHERE im.user_id=e.user_id AND im.outfit_id=e.id)`;
  return page<TrashEntry>(
    db,
    userId,
    sql`SELECT e.id,e.name,d.id AS deletionId,b.id AS batchId,b.kind AS batchKind,b.created_at AS createdAt,${image} AS imageId FROM ${table} d JOIN ${entity} e ON e.user_id=d.user_id AND e.id=${entityId} JOIN deletion_batches b ON b.user_id=d.user_id AND b.id=d.batch_id WHERE d.user_id=${userId} AND d.restored_at IS NULL AND ${cursorPredicate(query.cursor, sql`b.created_at`, sql`d.id`)} ORDER BY b.created_at DESC,d.id ASC LIMIT ${query.limit + 1}`,
    query.limit,
    (row) => row.deletionId,
  );
}
